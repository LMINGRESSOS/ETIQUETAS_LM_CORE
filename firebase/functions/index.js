const { onRequest } = require('firebase-functions/v2/https');
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const { randomUUID } = require('crypto');

const db = require('./database');
const authService = require('./auth');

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
const extratoRoutes = require('./routes/extrato.routes');
const logisticaRoutes = require('./routes/logistica.routes');
const auditoriaRoutes = require('./routes/auditoria.routes');

const app = express();

// Middleware
app.use(cors({ origin: true }));
app.use(bodyParser.json({ limit: '10mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '10mb' }));

// Background jobs (protegido por autenticação)
app.get('/api/system/run-background-jobs', authService.authMiddleware.bind(authService), async (req, res) => {
    try {
        const result = await runBackgroundJobs();
        res.json({ success: true, message: 'Background jobs executados com sucesso.', ...result });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

async function runBackgroundJobs() {
    // 1. Alterar etiquetas de trocos desmontados (após 45 dias) para 'em reutilizacao'
    const limitDate = new Date();
    limitDate.setDate(limitDate.getDate() - 45);
    const limitStr = limitDate.toISOString().split('T')[0];

    const assemblies = await db.all(
        "SELECT id, event_name, scanned_labels, status, updated_at, created_at FROM assemblies WHERE status = ?",
        ['desmontado']
    );

    let changedCount = 0;
    for (const assembly of assemblies) {
        const refDate = String(assembly.updated_at || assembly.created_at || '').split('T')[0];
        if (!refDate || refDate > limitStr) continue;

        let scanned = [];
        try {
            if (typeof assembly.scanned_labels === 'string') {
                scanned = JSON.parse(assembly.scanned_labels);
            } else if (Array.isArray(assembly.scanned_labels)) {
                scanned = assembly.scanned_labels;
            }
        } catch (e) {
            scanned = [];
        }

        if (Array.isArray(scanned)) {
            const labelIds = scanned
                .map(l => (l && typeof l === 'object') ? l.id : l)
                .filter(id => id !== null && id !== undefined && (typeof id === 'number' || typeof id === 'string') && String(id).trim() !== '');
            for (const lId of labelIds) {
                const res = await db.run(
                    "UPDATE labels SET status = 'em reutilizacao', event_id = NULL, event_name = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'consumida' AND deleted_at IS NULL",
                    [lId]
                );
                if (res && res.changes) changedCount += res.changes;
            }
        }
    }
    if (changedCount > 0) {
        console.log(`AutoReuseLabels: ${changedCount} etiquetas alteradas para 'em reutilizacao'.`);
    }
    return { changedCount };
}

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
app.use('/api/extrato', extratoRoutes);
app.use('/api/logistica', logisticaRoutes);
app.use('/api/auditoria', auditoriaRoutes);

// Health check
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Debug: verificar etiquetas por ID (autenticado)
app.get('/api/debug-label/:id', authService.authMiddleware.bind(authService), async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        const label = await db.get('SELECT * FROM labels WHERE id = ?', [id]);
        const auditLogs = await db.all(
            "SELECT * FROM audit_logs WHERE entity_type = 'label' AND entity_id = ? ORDER BY id DESC LIMIT 20",
            [id]
        );
        res.json({ label: label || null, found: !!label, auditLogs });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Consulta rápida de etiquetas (autenticado)
app.get('/api/query-labels', authService.authMiddleware.bind(authService), async (req, res) => {
    try {
        let sql = 'SELECT id, note_type, source, status, event_name, event_id, created_at, generation_datetime, created_by FROM labels WHERE deleted_at IS NULL';
        const params = [];

        if (req.query.note_type) {
            sql += ' AND note_type = ?';
            params.push(req.query.note_type);
        }
        if (req.query.source) {
            sql += ' AND source = ?';
            params.push(req.query.source);
        }
        if (req.query.status) {
            sql += ' AND status = ?';
            params.push(req.query.status);
        }
        if (req.query.after) {
            sql += ' AND generation_datetime >= ?';
            params.push(req.query.after);
        }
        if (req.query.before) {
            sql += ' AND generation_datetime <= ?';
            params.push(req.query.before);
        }
        sql += ' ORDER BY generation_datetime DESC';

        const labels = await db.all(sql, params);
        res.json({ count: labels.length, labels });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Scan: encontrar etiquetas "zumbi" (autenticado)
app.get('/api/scan-zombie-labels', authService.authMiddleware.bind(authService), async (req, res) => {
    try {
        // 1. Etiquetas deletadas mas com status reciclável
        const deletedButRecyclable = await db.all(
            "SELECT id, status, code, deleted_at, deletion_reason FROM labels WHERE deleted_at IS NOT NULL AND status IN ('consumida', 'aguardando', 'em reutilizacao')"
        );

        // 2. Etiquetas recicladas mais de 3x hoje (possível loop)
        const today = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().split('T')[0];
        const overRecycled = await db.all(
            "SELECT entity_id, COUNT(*) as recycle_count FROM audit_logs WHERE action = 'recreate' AND entity_type = 'label' AND DATE(created_at) = ? GROUP BY entity_id",
            [today]
        );
        const suspiciousRecycles = overRecycled.filter(r => r.recycle_count >= 3);

        // 3. Etiquetas com status 'em reutilizacao'
        const stuckReutilizacao = await db.all(
            "SELECT id, status, code, event_name, created_by FROM labels WHERE status = 'em reutilizacao' AND deleted_at IS NULL"
        );

        res.json({
            deletedButRecyclable: {
                count: deletedButRecyclable.length,
                labels: deletedButRecyclable
            },
            suspiciousRecyclestoday: {
                count: suspiciousRecycles.length,
                labels: suspiciousRecycles
            },
            stuckInReutilizacao: {
                count: stuckReutilizacao.length,
                labels: stuckReutilizacao
            }
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Expirar etiquetas montadas há mais de 1 mês -> "em reutilizacao"
app.get('/api/expire-mounted', authService.authMiddleware.bind(authService), async (req, res) => {
    try {
        const limit = parseInt(req.query.limit, 10) || 50;
        const dryRun = req.query.dry_run === '1';
        const oneMonthAgo = new Date();
        oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
        const cutoff = oneMonthAgo.toISOString().slice(0, 19);

        const staleLabels = await db.all(
            `SELECT id, event_name, updated_at, created_at FROM labels WHERE status = ? AND deleted_at IS NULL`,
            ['montada']
        );

        const toExpire = [];
        for (const label of staleLabels) {
            const labelDate = label.updated_at || label.created_at || '';
            if (labelDate && labelDate < cutoff) {
                toExpire.push(label);
            }
        }

        const batch = toExpire.slice(0, limit);
        let updatedCount = 0;

        if (!dryRun) {
            for (const label of batch) {
                await db.run(
                    'UPDATE labels SET status = ?, event_id = NULL, event_name = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
                    ['em reutilizacao', label.id]
                );
                await db.run(
                    'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                    ['system', 'update', 'label', label.id, JSON.stringify({ status_change: 'montada -> em reutilizacao', reason: 'montada há mais de 1 mês' })]
                );
                updatedCount++;
            }
        }

        res.json({
            success: true,
            dry_run: dryRun,
            total_montadas: staleLabels.length,
            total_expired_eligible: toExpire.length,
            processed_this_batch: dryRun ? 0 : updatedCount,
            remaining: Math.max(0, toExpire.length - limit),
            cutoff_date: cutoff,
            labels: batch.map(l => ({ id: l.id, event_name: l.event_name }))
        });
    } catch (error) {
        console.error('Erro ao expirar etiquetas montadas:', error);
        res.status(500).json({ error: error.message });
    }
});

// One-time migration: assign event_id (UUID) to all assemblies and disassemblies that lack one
app.post('/api/migrate-event-ids', authService.authMiddleware.bind(authService), async (req, res) => {
    if (req.user.role !== 'master') {
        return res.status(403).json({ error: 'Apenas master pode executar migrações' });
    }

    try {
        const results = { assemblies_updated: 0, disassemblies_updated: 0, matches: [] };

        // 1. Get all assemblies without event_id (SELECT must include event_id!)
        const assemblies = await db.all(
            `SELECT id, event_id, event_name, created_at FROM assemblies WHERE event_id IS NULL OR event_id = ''`
        );

        // 2. Assign a unique UUID to each assembly
        for (const a of assemblies) {
            const uuid = randomUUID();
            await db.run('UPDATE assemblies SET event_id = ? WHERE id = ?', [uuid, a.id]);
            a.event_id = uuid;
            results.assemblies_updated++;
        }

        const allAssemblies = await db.all(
            `SELECT id, event_id, event_name, created_at FROM assemblies`
        );

        // 3. Get all disassemblies without event_id (SELECT must include event_id!)
        const disassemblies = await db.all(
            `SELECT id, event_id, event_name, created_at FROM disassemblies WHERE event_id IS NULL OR event_id = ''`
        );

        // 4. Match each disassembly to the best assembly by name + closest date
        for (const d of disassemblies) {
            const dName = (d.event_name || '').toLowerCase().trim();
            const dDate = new Date(d.created_at);

            const candidates = allAssemblies.filter(a =>
                (a.event_name || '').toLowerCase().trim() === dName
            );

            if (candidates.length === 0) {
                const uuid = randomUUID();
                await db.run('UPDATE disassemblies SET event_id = ? WHERE id = ?', [uuid, d.id]);
                results.disassemblies_updated++;
                results.matches.push({ dis_id: d.id, event_name: d.event_name, match: 'orphan', uuid });
                continue;
            }

            let bestMatch = null;
            let bestDiff = Infinity;

            for (const a of candidates) {
                const aDate = new Date(a.created_at);
                const diff = dDate - aDate;
                if (diff >= 0 && diff < bestDiff) {
                    bestDiff = diff;
                    bestMatch = a;
                }
            }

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
                    days_diff: Math.round(bestDiff / (1000 * 60 * 60 * 24))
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

app.post('/api/migrate-managers-backdate', authService.authMiddleware.bind(authService), async (req, res) => {
    if (req.user.role !== 'master') {
        return res.status(403).json({ error: 'Apenas master pode executar migrações' });
    }

    try {
        const disassembliesQuery = await db.all("SELECT id, event_id, event_name, manager_ids FROM disassemblies");
        const assembliesQuery = await db.all("SELECT id, event_id, event_name, manager_ids FROM assemblies");

        let updateCount = 0;
        let errors = 0;
        const updated = [];

        for (const d of disassembliesQuery) {
            const assembly = assembliesQuery.find(a =>
                (a.event_id && d.event_id && a.event_id === d.event_id) ||
                (!a.event_id && !d.event_id && a.event_name && d.event_name && a.event_name === d.event_name)
            );

            if (assembly && assembly.manager_ids) {
                let dManagerIds = [];
                try {
                    if (d.manager_ids) {
                        dManagerIds = typeof d.manager_ids === 'string' ? JSON.parse(d.manager_ids) : d.manager_ids;
                    }
                } catch (e) {}

                let aManagerIds = [];
                try {
                    if (assembly.manager_ids) {
                        aManagerIds = typeof assembly.manager_ids === 'string' ? JSON.parse(assembly.manager_ids) : assembly.manager_ids;
                    }
                } catch (e) {}

                if ((!dManagerIds || dManagerIds.length === 0) && aManagerIds.length > 0) {
                    try {
                        await db.run("UPDATE disassemblies SET manager_ids = ? WHERE id = ?", [JSON.stringify(aManagerIds), d.id]);
                        updateCount++;
                        updated.push(d.id);
                    } catch (e) {
                        errors++;
                    }
                }
            }
        }

        res.json({ success: true, updated_count: updateCount, errors, updated_ids: updated });
    } catch (error) {
        console.error('Manager backdate migration error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Exportar como Cloud Function (acesso público - autenticação gerenciada pelo app)
exports.api = onRequest({ region: 'southamerica-east1', invoker: 'public', memory: '1GiB' }, app);
