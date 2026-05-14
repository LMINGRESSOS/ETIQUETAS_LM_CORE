const express = require('express');
const router = express.Router();
const authService = require('../auth');
const db = require('../database');

// Todas as rotas requerem autenticação
router.use(authService.authMiddleware.bind(authService));

// Salvar uma montagem
router.post('/', async (req, res) => {
    try {
        const { event_name, total_value, scanned_labels, box_count, box_data } = req.body;

        if (!event_name || total_value === undefined || !scanned_labels) {
            return res.status(400).json({ error: 'event_name, total_value e scanned_labels são obrigatórios' });
        }

        const scannedLabelsJson = JSON.stringify(scanned_labels);
        const boxes = box_count || 0;
        const boxDataJson = box_data ? JSON.stringify(box_data) : '[]';

        const result = await db.run(
            `INSERT INTO assemblies (event_name, total_value, scanned_labels, box_count, box_data, created_by)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [event_name, parseFloat(total_value), scannedLabelsJson, boxes, boxDataJson, req.user.id]
        );

        const assemblyId = result.id || result.lastID;

        // Registrar log de auditoria
        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, 'create', 'assembly', assemblyId, JSON.stringify({ event_name, total_value, label_count: scanned_labels.length, box_count: boxes })]
        );

        res.status(201).json({ success: true, assemblyId });
    } catch (error) {
        console.error('Erro ao salvar montagem:', error);
        res.status(500).json({ error: 'Erro ao salvar montagem', details: error.message });
    }
});

// Editar uma montagem
router.put('/:id', async (req, res) => {
    try {
        const id = req.params.id;
        const { event_name, total_value, scanned_labels, box_count, box_data } = req.body;

        if (!event_name || total_value === undefined || !scanned_labels) {
            return res.status(400).json({ error: 'event_name, total_value e scanned_labels são obrigatórios' });
        }

        const scannedLabelsJson = JSON.stringify(scanned_labels);
        const boxes = box_count || 0;
        const boxDataJson = box_data ? JSON.stringify(box_data) : '[]';

        await db.run(
            `UPDATE assemblies 
             SET event_name = ?, total_value = ?, scanned_labels = ?, box_count = ?, box_data = ?
             WHERE id = ?`,
            [event_name, parseFloat(total_value), scannedLabelsJson, boxes, boxDataJson, id]
        );

        // Registrar log de auditoria
        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, 'update', 'assembly', id, JSON.stringify({ event_name, total_value, label_count: scanned_labels.length, box_count: boxes })]
        );

        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao atualizar montagem:', error);
        res.status(500).json({ error: 'Erro ao atualizar montagem' });
    }
});

// Deletar uma montagem
router.delete('/:id', async (req, res) => {
    try {
        const id = req.params.id;

        // Registrar log de auditoria ANTES de deletar
        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, 'delete', 'assembly', id, JSON.stringify({ action: 'deleted' })]
        );

        await db.run('DELETE FROM assemblies WHERE id = ?', [id]);

        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao deletar montagem:', error);
        res.status(500).json({ error: 'Erro ao deletar montagem' });
    }
});

// Listar montagens (histórico)
router.get('/', async (req, res) => {
    try {
        const sql = `
            SELECT a.*, u.username as created_by_username
            FROM assemblies a
            JOIN users u ON a.created_by = u.id
            ORDER BY a.created_at DESC
        `;
        const assemblies = await db.all(sql);
        
        // Buscar informações básicas de todas as etiquetas para enriquecer o histórico
        const allLabels = await db.all("SELECT id, code, note_type FROM labels");
        const labelMap = {};
        allLabels.forEach(l => labelMap[l.id] = l);

        assemblies.forEach(a => {
            if (a.scanned_labels) {
                try {
                    const parsed = JSON.parse(a.scanned_labels);
                    a.scanned_labels_data = parsed.map(lbl => {
                        const id = typeof lbl === 'object' ? lbl.id : lbl;
                        const box = typeof lbl === 'object' ? (lbl.box || 1) : 1;
                        const labelInfo = labelMap[id] || {};
                        return {
                            id: id,
                            box: box,
                            code: labelInfo.code || '-',
                            note_type: labelInfo.note_type || 'Desconhecido'
                        };
                    });
                } catch(e) {}
            }
        });

        res.json(assemblies);
    } catch (error) {
        console.error('Erro ao listar montagens:', error);
        res.status(500).json({ error: 'Erro ao listar montagens' });
    }
});

module.exports = router;
