const { onRequest } = require('firebase-functions/v2/https');
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');

// Importar rotas
const authRoutes = require('./routes/auth.routes');
const usersRoutes = require('./routes/users.routes');
const labelsRoutes = require('./routes/labels.routes');
const logsRoutes = require('./routes/logs.routes');
const assembliesRoutes = require('./routes/assemblies.routes');
const disassembliesRoutes = require('./routes/disassemblies.routes');
const blocagemRoutes = require('./routes/blocagem.routes');
const fluxoRoutes = require('./routes/fluxo.routes');
const clientsRoutes = require('./routes/clients.routes');
const blacklistRoutes = require('./routes/blacklist.routes');
const calendarioRoutes = require('./routes/calendario.routes');

const app = express();

// Middleware
app.use(cors({ origin: true }));
app.use(bodyParser.json({ limit: '10mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '10mb' }));

// Rotas da API
app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/labels', labelsRoutes);
app.use('/api/logs', logsRoutes);
app.use('/api/assemblies', assembliesRoutes);
app.use('/api/disassemblies', disassembliesRoutes);
app.use('/api/blocagem', blocagemRoutes);
app.use('/api/fluxo', fluxoRoutes);
app.use('/api/clients', clientsRoutes);
app.use('/api/blacklist', blacklistRoutes);
app.use('/api/calendario', calendarioRoutes);

// Health check
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// One-time migration: assign event_id (UUID) to all assemblies and disassemblies that lack one
const { randomUUID } = require('crypto');
const db = require('./database');
const authService = require('./auth');

app.post('/api/migrate-event-ids', authService.authMiddleware.bind(authService), async (req, res) => {
    if (req.user.role !== 'master') {
        return res.status(403).json({ error: 'Apenas master pode executar migrações' });
    }

    try {
        const results = { assemblies_updated: 0, disassemblies_updated: 0, matches: [] };

        // 1. Get all assemblies without event_id
        const assemblies = await db.all(
            `SELECT id, event_name, created_at FROM assemblies WHERE event_id IS NULL OR event_id = ''`
        );

        // 2. Assign a unique UUID to each assembly
        for (const a of assemblies) {
            const uuid = randomUUID();
            await db.run('UPDATE assemblies SET event_id = ? WHERE id = ?', [uuid, a.id]);
            a.event_id = uuid;
            results.assemblies_updated++;
        }

        // Also get assemblies that already have event_id (for matching disassemblies)
        const allAssemblies = await db.all(
            `SELECT id, event_id, event_name, created_at FROM assemblies`
        );

        // 3. Get all disassemblies without event_id
        const disassemblies = await db.all(
            `SELECT id, event_name, created_at FROM disassemblies WHERE event_id IS NULL OR event_id = ''`
        );

        // 4. Match each disassembly to the best assembly by name + closest date
        for (const d of disassemblies) {
            const dName = (d.event_name || '').toLowerCase().trim();
            const dDate = new Date(d.created_at);

            // Find assemblies with matching name
            const candidates = allAssemblies.filter(a => 
                (a.event_name || '').toLowerCase().trim() === dName
            );

            if (candidates.length === 0) {
                // No matching assembly - assign its own UUID
                const uuid = randomUUID();
                await db.run('UPDATE disassemblies SET event_id = ? WHERE id = ?', [uuid, d.id]);
                results.disassemblies_updated++;
                results.matches.push({ dis_id: d.id, event_name: d.event_name, match: 'orphan', uuid });
                continue;
            }

            // Find the assembly with the closest created_at BEFORE the disassembly
            let bestMatch = null;
            let bestDiff = Infinity;

            for (const a of candidates) {
                const aDate = new Date(a.created_at);
                const diff = dDate - aDate; // positive = disassembly is after assembly (correct)
                if (diff >= 0 && diff < bestDiff) {
                    bestDiff = diff;
                    bestMatch = a;
                }
            }

            // If no assembly before disassembly, use the absolute closest
            if (!bestMatch) {
                for (const a of candidates) {
                    const aDate = new Date(a.created_at);
                    const diff = Math.abs(dDate - aDate);
                    if (diff < bestDiff) {
                        bestDiff = diff;
                        bestMatch = a;
                    }
                }
            }

            if (bestMatch && bestMatch.event_id) {
                await db.run('UPDATE disassemblies SET event_id = ? WHERE id = ?', [bestMatch.event_id, d.id]);
                results.disassemblies_updated++;
                results.matches.push({ 
                    dis_id: d.id, 
                    asm_id: bestMatch.id, 
                    event_name: d.event_name, 
                    match: 'paired', 
                    uuid: bestMatch.event_id,
                    days_diff: Math.round(bestDiff / (1000*60*60*24))
                });
            } else {
                const uuid = randomUUID();
                await db.run('UPDATE disassemblies SET event_id = ? WHERE id = ?', [uuid, d.id]);
                results.disassemblies_updated++;
                results.matches.push({ dis_id: d.id, event_name: d.event_name, match: 'orphan', uuid });
            }
        }

        res.json({ success: true, results });
    } catch (error) {
        console.error('Migration error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Exportar como Cloud Function (acesso público - autenticação gerenciada pelo app)
exports.api = onRequest({ region: 'southamerica-east1', invoker: 'public', memory: '1GiB' }, app);