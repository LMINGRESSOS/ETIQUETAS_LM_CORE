const express = require('express');
const router = express.Router();
const authService = require('../auth');
const db = require('../database');

// Todas as rotas requerem autenticação
router.use(authService.authMiddleware.bind(authService));

// Salvar uma desmontagem
router.post('/', async (req, res) => {
    try {
        const { event_name, total_value, scanned_labels, justification, is_total, loose_change } = req.body;

        if (!event_name || total_value === undefined || !scanned_labels) {
            return res.status(400).json({ error: 'event_name, total_value e scanned_labels são obrigatórios' });
        }

        const scannedLabelsJson = JSON.stringify(scanned_labels);

        const result = await db.run(
            `INSERT INTO disassemblies (event_name, total_value, scanned_labels, justification, is_total, loose_change, created_at, created_by)
             VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)`,
            [event_name, parseFloat(total_value), scannedLabelsJson, justification ? justification.trim() : null, is_total ? 1 : 0, parseFloat(loose_change) || 0, req.user.id]
        );

        const disassemblyId = result.id || result.lastID;

        // Registrar log de auditoria
        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, 'create', 'disassembly', disassemblyId, JSON.stringify({ event_name, total_value, label_count: scanned_labels.length })]
        );

        // --- Lógica de Ciclo de Vida (Status da Etiqueta) ---
        try {
            const disassembledIds = new Set(scanned_labels.map(l => Number(typeof l === 'object' ? l.id : l)));
            
            // 1. Apenas o que foi efetivamente desmontado agora ganha status 'em reutilizacao'
            for (const labelId of disassembledIds) {
                await db.run('UPDATE labels SET status = ? WHERE id = ?', ['em reutilizacao', labelId]);
            }
            // O restante das etiquetas da montagem continuam como 'montada' para permitir desmontagem parcial futura.
        } catch (statusError) {
            console.error('Erro ao atualizar status das etiquetas (não fatal):', statusError);
        }
        // ---------------------------------------------------

        res.status(201).json({ success: true, disassemblyId });
    } catch (error) {
        console.error('Erro ao salvar desmontagem:', error);
        res.status(500).json({ error: 'Erro ao salvar desmontagem', details: error.message });
    }
});

// Listar desmontagens (histórico)
router.get('/', async (req, res) => {
    try {
        let sql = `
            SELECT d.*, u.username as created_by_username
            FROM disassemblies d
            JOIN users u ON d.created_by = u.id
        `;
        const params = [];

        if (req.query.event_name) {
            sql += ` WHERE LOWER(d.event_name) = ?`;
            params.push(String(req.query.event_name).toLowerCase());
        }

        sql += ` ORDER BY d.created_at DESC`;
        
        const disassemblies = await db.all(sql, params);
        res.json(disassemblies);
    } catch (error) {
        console.error('Erro ao listar desmontagens:', error);
        res.status(500).json({ error: 'Erro ao listar desmontagens' });
    }
});

module.exports = router;
