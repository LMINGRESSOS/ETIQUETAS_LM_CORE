const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('./database');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// Gerar segredo aleatório a cada inicialização do servidor
// Isso invalidará todos os tokens existentes quando o servidor reiniciar
const JWT_SECRET = crypto.randomBytes(64).toString('hex');
const JWT_EXPIRES_IN = '3h';

// Identificador único desta instância do servidor
// Usado para detectar se o servidor foi reiniciado
const SERVER_SESSION_ID = crypto.randomBytes(16).toString('hex');

// Log secret generation (for debug purposes)
try {
    const logDir = process.pkg ? path.dirname(process.execPath) : __dirname;
    const logPath = path.join(logDir, 'server_debug.log');
    const timestamp = new Date().toISOString();
    const secretHash = crypto.createHash('md5').update(JWT_SECRET).digest('hex').substring(0, 8);
    fs.appendFileSync(logPath, `[${timestamp}] [PID:${process.pid}] NEW JWT SECRET GENERATED (Hash: ${secretHash})\n`);
    fs.appendFileSync(logPath, `[${timestamp}] [PID:${process.pid}] SERVER SESSION ID: ${SERVER_SESSION_ID.substring(0, 8)}...\n`);
} catch (e) {
    console.error('Falha ao logar segredo:', e);
}

class AuthService {
    // Login
    async login(username, password) {
        try {
            const user = await db.get('SELECT * FROM users WHERE username = ?', [username]);

            if (!user) {
                return { success: false, message: 'Usuário não encontrado' };
            }

            const passwordMatch = await bcrypt.compare(password, user.password_hash);

            if (!passwordMatch) {
                return { success: false, message: 'Senha incorreta' };
            }

            const token = jwt.sign(
                { id: user.id, username: user.username, role: user.role },
                JWT_SECRET,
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
    verifyToken(token) {
        try {
            const decoded = jwt.verify(token, JWT_SECRET);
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

        const token = authHeader.replace('Bearer ', '');
        const result = this.verifyToken(token);

        if (!result.valid) {
            return res.status(401).json({ error: result.message });
        }

        req.user = result.user;
        next();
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
                // Verificar se username já existe (exceto para o próprio usuário)
                const existing = await db.get('SELECT id FROM users WHERE username = ? AND id != ?', [username, userId]);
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
