const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('./database');
const crypto = require('crypto');
const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');

const JWT_EXPIRES_IN = '8h';
const SERVER_SESSION_ID = crypto.randomBytes(16).toString('hex');

// JWT secret persistido no Firestore para sobreviver a restarts da Cloud Function
let JWT_SECRET = null;

async function getOrCreateJwtSecret() {
    if (JWT_SECRET) return JWT_SECRET;

    const firestore = admin.firestore();
    const configRef = firestore.collection('_config').doc('jwt');

    try {
        const doc = await configRef.get();
        if (doc.exists && doc.data().secret) {
            JWT_SECRET = doc.data().secret;
            console.log('[AUTH] JWT Secret carregado do Firestore.');
        } else {
            JWT_SECRET = crypto.randomBytes(64).toString('hex');
            await configRef.set({ secret: JWT_SECRET, created_at: FieldValue.serverTimestamp() });
            console.log('[AUTH] JWT Secret gerado e salvo no Firestore.');
        }
    } catch (err) {
        // Não usar/cachear segredo temporário: ele invalidava todos os tokens válidos nesta instância
        // (e os tokens assinados com ele não valiam nas outras) até a instância ser reciclada.
        // Propaga o erro; a próxima chamada tenta ler o Firestore de novo.
        JWT_SECRET = null;
        console.error('[AUTH] Erro ao carregar JWT Secret do Firestore:', err.message);
        throw err;
    }

    return JWT_SECRET;
}

console.log(`[AUTH] Session ID: ${SERVER_SESSION_ID.substring(0, 8)}...`);

class AuthService {
    // Login
    async login(username, password) {
        try {
            let user = await db.get('SELECT * FROM users WHERE username = ?', [username]);
            if (!user && typeof username === 'string') {
                user = await db.get('SELECT * FROM users WHERE LOWER(username) = ?', [username.trim().toLowerCase()]);
            }

            if (!user) {
                return { success: false, message: 'Usuário não encontrado' };
            }

            const passwordMatch = await bcrypt.compare(password, user.password_hash);

            if (!passwordMatch) {
                return { success: false, message: 'Senha incorreta' };
            }

            const secret = await getOrCreateJwtSecret();
            const token = jwt.sign(
                { id: user.id, username: user.username, role: user.role },
                secret,
                { expiresIn: JWT_EXPIRES_IN }
            );

            // Registrar log de login
            await db.run(
                'INSERT INTO audit_logs (user_id, action, entity_type, entity_id) VALUES (?, ?, ?, ?)',
                [user.id, 'login', 'user', user.id]
            );

            return {
                success: true,
                token,
                user: {
                    id: user.id,
                    username: user.username,
                    role: user.role
                }
            };
        } catch (error) {
            console.error('Erro no login:', error);
            return { success: false, message: 'Erro no servidor' };
        }
    }

    // Verificar token
    async verifyToken(token) {
        try {
            const secret = await getOrCreateJwtSecret();
            const decoded = jwt.verify(token, secret);
            return { valid: true, user: decoded };
        } catch (error) {
            return { valid: false, message: 'Token inválido ou expirado' };
        }
    }

    // Middleware de autenticação
    authMiddleware(req, res, next) {
        const authHeader = req.headers.authorization;

        if (!authHeader) {
            return res.status(401).json({ error: 'Token não fornecido' });
        }

        const token = authHeader.replace(/^Bearer\s+/i, '').trim();
        this.verifyToken(token).then(result => {
            if (!result.valid) {
                return res.status(401).json({ error: result.message });
            }
            req.user = result.user;
            next();
        }).catch(err => {
            console.error('Erro no authMiddleware:', err);
            return res.status(500).json({ error: 'Erro interno de autenticação' });
        });
    }

    // Middleware de autorização por role
    roleMiddleware(allowedRoles) {
        return (req, res, next) => {
            if (!req.user) {
                return res.status(401).json({ error: 'Usuário não autenticado' });
            }

            if (!allowedRoles.includes(req.user.role)) {
                return res.status(403).json({ error: 'Acesso negado' });
            }

            next();
        };
    }

    // Criar novo usuário (apenas Master)
    async createUser(username, password, role) {
        try {
            const existingUser = await db.get('SELECT id FROM users WHERE username = ?', [username]);

            if (existingUser) {
                return { success: false, message: 'Usuário já existe' };
            }

            const passwordHash = await bcrypt.hash(password, 10);
            const result = await db.run(
                'INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)',
                [username, passwordHash, role]
            );

            // Cache persistente do JOIN de users (30 min): sem invalidar, o INNER JOIN users
            // (ex: listagem de etiquetas) descartava as linhas do usuário recém-criado.
            await db.invalidateCache('join_users');

            return { success: true, userId: result.id };
        } catch (error) {
            console.error('Erro ao criar usuário:', error);
            return { success: false, message: 'Erro ao criar usuário' };
        }
    }

    // Listar usuários
    async listUsers() {
        try {
            const users = await db.all('SELECT id, username, role, created_at FROM users ORDER BY created_at DESC');
            return { success: true, users };
        } catch (error) {
            console.error('Erro ao listar usuários:', error);
            return { success: false, message: 'Erro ao listar usuários' };
        }
    }

    // Atualizar usuário
    async updateUser(userId, data) {
        try {
            const { username, password, role } = data;
            const updates = [];
            const params = [];

            if (username) {
                // Comparação de id feita em JS: "id != ?" não funciona no adapter Firestore
                // ('id' é virtual/_numericId) e podia acusar o próprio usuário como duplicado.
                const sameName = await db.all('SELECT id FROM users WHERE username = ?', [username]);
                const existing = sameName.find(u => String(u.id) !== String(userId));
                if (existing) {
                    return { success: false, message: 'Nome de usuário já está em uso' };
                }
                updates.push('username = ?');
                params.push(username);
            }

            if (password) {
                const passwordHash = await bcrypt.hash(password, 10);
                updates.push('password_hash = ?');
                params.push(passwordHash);
            }

            if (role) {
                updates.push('role = ?');
                params.push(role);
            }

            if (updates.length === 0) {
                return { success: true, message: 'Nenhuma alteração necessária' };
            }

            params.push(userId);
            const sql = `UPDATE users SET ${updates.join(', ')} WHERE id = ?`;

            await db.run(sql, params);
            await db.invalidateCache('join_users');
            return { success: true };
        } catch (error) {
            console.error('Erro ao atualizar usuário:', error);
            return { success: false, message: 'Erro ao atualizar usuário' };
        }
    }

    // Deletar usuário
    async deleteUser(userId) {
        try {
            await db.run('DELETE FROM users WHERE id = ?', [userId]);
            await db.invalidateCache('join_users');
            return { success: true };
        } catch (error) {
            console.error('Erro ao deletar usuário:', error);
            return { success: false, message: 'Erro ao deletar usuário' };
        }
    }
}

const authService = new AuthService();
module.exports = authService;
module.exports.SERVER_SESSION_ID = SERVER_SESSION_ID;
