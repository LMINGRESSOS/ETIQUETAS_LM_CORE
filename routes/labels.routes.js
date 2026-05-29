const express = require('express');
const router = express.Router();
const authService = require('../auth');
const db = require('../database');
const { exec } = require('child_process');

// Sincronização do relógio do Windows
function syncWindowsClock() {
    if (process.platform !== 'win32') return;
    exec('net start w32time 2>nul & w32tm /resync /force', { shell: 'cmd.exe' }, (error) => {
        if (error) {
            console.log('[INFO] Sync relógio falhou (pode precisar de privilégio admin)');
        } else {
            console.log('[INFO] Relógio sincronizado');
        }
    });
}

// Todas as rotas requerem autenticação
router.use(authService.authMiddleware.bind(authService));

// Listar todas as etiquetas
router.get('/', async (req, res) => {
    try {
        const { note_type, start_date, end_date, created_by, show_deleted, view } = req.query;
        let sql = `
      SELECT l.*, u.username as created_by_username,
             du.username as deleted_by_username,
             a.created_at as assembly_date
      FROM labels l 
      JOIN users u ON l.created_by = u.id 
      LEFT JOIN users du ON l.deleted_by = du.id
      LEFT JOIN (SELECT event_name, MAX(created_at) as created_at FROM assemblies GROUP BY event_name) a 
        ON l.event_name = a.event_name
      WHERE 1=1
    `;
        const params = [];

        // Filtro por módulo de origem
        if (view === 'desmontagem') {
            sql += " AND (l.source = ? OR l.event_name IS NOT NULL OR l.source IS NULL)";
            params.push('desmontagem');
        }

        // Blocagem e Desmontagem: contagem universal (ignora filtro por usuário)
        if (view === 'blocagem' || view === 'desmontagem') {
            sql += ' AND l.deleted_at IS NULL';
        } else if (req.user.role !== 'master') {
            // Se não for master, filtra apenas as próprias etiquetas e esconde deletadas
            sql += ' AND l.created_by = ?';
            params.push(req.user.id);
            sql += ' AND l.deleted_at IS NULL';
        } else {
            // Master: mostrar deletadas apenas se solicitado via filtro
            if (!show_deleted || show_deleted === 'false') {
                sql += ' AND l.deleted_at IS NULL';
            }
            if (created_by) {
                sql += ' AND l.created_by = ?';
                params.push(created_by);
            }
        }

        if (note_type) {
            sql += ' AND l.note_type = ?';
            params.push(note_type);
        }

        if (start_date) {
            if (view === 'desmontagem') {
                sql += ' AND DATE(COALESCE(a.created_at, l.generation_datetime)) >= DATE(?)';
            } else {
                sql += ' AND DATE(l.generation_datetime) >= DATE(?)';
            }
            params.push(start_date);
        }

        if (end_date) {
            if (view === 'desmontagem') {
                sql += ' AND DATE(COALESCE(a.created_at, l.generation_datetime)) <= DATE(?)';
            } else {
                sql += ' AND DATE(l.generation_datetime) <= DATE(?)';
            }
            params.push(end_date);
        }

        if (req.query.search) {
            const search = req.query.search;
            const isNumeric = /^\d+$/.test(search);

            if (isNumeric) {
                sql += ' AND (l.id = ? OR l.code LIKE ?)';
                params.push(search, `%${search}%`);
            } else {
                sql += ' AND (l.code LIKE ? OR l.event_name LIKE ?)';
                params.push(`%${search}%`, `%${search}%`);
            }
        }

        sql += ' ORDER BY l.created_at DESC';

        const labels = await db.all(sql, params);
        res.json(labels);
    } catch (error) {
        console.error('Erro ao listar etiquetas:', error);
        res.status(500).json({ error: 'Erro ao listar etiquetas' });
    }
});

// Buscar etiqueta por ID
router.get('/:id', async (req, res) => {
    try {
        const label = await db.get(
            `SELECT l.*, u.username as created_by_username 
       FROM labels l 
       JOIN users u ON l.created_by = u.id 
       WHERE l.id = ?`,
            [req.params.id]
        );

        if (!label) {
            return res.status(404).json({ error: 'Etiqueta não encontrada' });
        }

        res.json(label);
    } catch (error) {
        console.error('Erro ao buscar etiqueta:', error);
        res.status(500).json({ error: 'Erro ao buscar etiqueta' });
    }
});

// Criar nova etiqueta (com suporte a lote)
router.post('/', async (req, res) => {
    try {
        syncWindowsClock();

        const { note_type, generation_datetime, room_time, time_matches, barcode_data, event_name, quantity, source } = req.body;
        const labelSource = source === 'etiqueta' ? 'etiqueta' : 'desmontagem';

        if (!note_type || !generation_datetime || time_matches === undefined) {
            return res.status(400).json({
                error: 'note_type, generation_datetime e time_matches são obrigatórios'
            });
        }

        if (!['2', '5', '10', 'bloco'].includes(note_type)) {
            return res.status(400).json({
                error: 'note_type deve ser 2, 5, 10 ou bloco'
            });
        }
        
        const qty = quantity ? parseInt(quantity, 10) : 1;
        if (isNaN(qty) || qty < 1 || qty > 100) {
            return res.status(400).json({ error: 'Quantidade inválida (deve ser entre 1 e 100)' });
        }

        const userId = req.user.id;
        const genDate = new Date(generation_datetime);
        if (isNaN(genDate.getTime())) {
            return res.status(400).json({ error: 'generation_datetime inválido' });
        }
        const pad = (n) => String(n).padStart(2, '0');
        const day = pad(genDate.getDate());
        const month = pad(genDate.getMonth() + 1);
        const year = String(genDate.getFullYear()).slice(-2);
        const hours = pad(genDate.getHours());
        const minutes = pad(genDate.getMinutes());
        
        const createdLabels = [];

        for (let i = 0; i < qty; i++) {
            const seconds = pad(new Date().getSeconds());
            const timestamp = `${day}${month}${year}${hours}${minutes}${seconds}`;
            const tempCode = `TEMP-${Date.now()}-${Math.random()}`;

            const result = await db.run(
                `INSERT INTO labels (created_by, note_type, generation_datetime, room_time, time_matches, barcode_data, code, print_count, event_name, source)
                VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
                [req.user.id, note_type, generation_datetime, room_time || null, time_matches, barcode_data || null, tempCode, event_name || null, labelSource]
            );

            const labelId = result.id;
            if (!labelId) {
                throw new Error('Falha ao obter ID da etiqueta criada');
            }
            const finalCode = `${labelId}U${userId}${timestamp}`;

            await db.run('UPDATE labels SET code = ? WHERE id = ?', [finalCode, labelId]);

            // Registrar log
            await db.run(
                'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                [req.user.id, 'create', 'label', labelId, JSON.stringify({ note_type, generation_datetime, time_matches, event_name: event_name || null, mass_creation: qty > 1 })]
            );

            const createdLabel = await db.get(
                `SELECT l.*, u.username as created_by_username
                 FROM labels l
                 JOIN users u ON l.created_by = u.id
                 WHERE l.id = ?`,
                [labelId]
            );
            
            createdLabels.push(createdLabel);
        }

        res.status(201).json({ success: true, labelId: createdLabels[0].id, label: createdLabels[0], labels: createdLabels });
    } catch (error) {
        console.error('Erro ao criar etiqueta:', error);
        res.status(500).json({ error: 'Erro ao criar etiqueta', details: error.message });
    }
});

// Editar etiqueta (Master e Editor)
router.put('/:id', authService.roleMiddleware(['master', 'editor']), async (req, res) => {
    try {
        const { note_type, room_time, time_matches, barcode_data, status } = req.body;
        const labelId = parseInt(req.params.id);

        const originalLabel = await db.get('SELECT * FROM labels WHERE id = ?', [labelId]);

        if (!originalLabel) {
            return res.status(404).json({ error: 'Etiqueta não encontrada' });
        }

        if (req.user.role !== 'master' && originalLabel.created_by !== req.user.id) {
            return res.status(403).json({ error: 'Você só pode editar etiquetas que você mesmo criou.' });
        }

        const result = await db.run(
            `UPDATE labels 
       SET note_type = COALESCE(?, note_type),
           room_time = ?,
           time_matches = COALESCE(?, time_matches),
           barcode_data = COALESCE(?, barcode_data),
           status = COALESCE(?, status),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
            [note_type, room_time, time_matches, barcode_data, status || null, labelId]
        );

        if (result.changes === 0) {
            return res.status(404).json({ error: 'Etiqueta não encontrada' });
        }

        const changes = {};
        if (note_type && note_type !== originalLabel.note_type) changes.note_type = { from: originalLabel.note_type, to: note_type };
        if (room_time !== originalLabel.room_time) changes.room_time = { from: originalLabel.room_time, to: room_time };
        if (time_matches !== undefined && time_matches !== originalLabel.time_matches) changes.time_matches = { from: originalLabel.time_matches, to: time_matches };
        if (status && status !== originalLabel.status) changes.status = { from: originalLabel.status, to: status };

        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, 'update', 'label', labelId, JSON.stringify(changes)]
        );

        const updatedLabel = await db.get(
            `SELECT l.*, u.username as created_by_username FROM labels l JOIN users u ON l.created_by = u.id WHERE l.id = ?`,
            [labelId]
        );

        res.json({ success: true, label: updatedLabel });
    } catch (error) {
        console.error('Erro ao editar etiqueta:', error);
        res.status(500).json({ error: 'Erro ao editar etiqueta' });
    }
});

// Deletar etiqueta - Master: delete real / Editor: soft delete com justificativa
router.delete('/:id', async (req, res) => {
    try {
        const labelId = parseInt(req.params.id);
        const { reason } = req.body;

        if (req.user.role === 'master') {
            // Master faz delete real
            const result = await db.run('DELETE FROM labels WHERE id = ?', [labelId]);
            if (result.changes === 0) {
                return res.status(404).json({ error: 'Etiqueta não encontrada' });
            }
            await db.run(
                'INSERT INTO audit_logs (user_id, action, entity_type, entity_id) VALUES (?, ?, ?, ?)',
                [req.user.id, 'delete', 'label', labelId]
            );
        } else {
            // Editor faz soft delete com justificativa obrigatória
            if (!reason || reason.trim() === '') {
                return res.status(400).json({ error: 'Justificativa é obrigatória para exclusão' });
            }

            const label = await db.get('SELECT * FROM labels WHERE id = ? AND created_by = ?', [labelId, req.user.id]);
            if (!label) {
                return res.status(404).json({ error: 'Etiqueta não encontrada ou sem permissão' });
            }

            await db.run(
                'UPDATE labels SET deleted_at = CURRENT_TIMESTAMP, deleted_by = ?, deletion_reason = ? WHERE id = ?',
                [req.user.id, reason.trim(), labelId]
            );

            await db.run(
                'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                [req.user.id, 'soft_delete', 'label', labelId, JSON.stringify({ reason: reason.trim() })]
            );
        }

        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao deletar etiqueta:', error);
        res.status(500).json({ error: 'Erro ao deletar etiqueta' });
    }
});

// Restaurar etiqueta (apenas Master)
router.post('/:id/restore', authService.roleMiddleware(['master']), async (req, res) => {
    try {
        const labelId = parseInt(req.params.id);

        const result = await db.run(
            'UPDATE labels SET deleted_at = NULL, deleted_by = NULL, deletion_reason = NULL WHERE id = ?',
            [labelId]
        );

        if (result.changes === 0) {
            return res.status(404).json({ error: 'Etiqueta não encontrada' });
        }

        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, 'restore', 'label', labelId, JSON.stringify({ action: 'restore' })]
        );

        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao restaurar etiqueta:', error);
        res.status(500).json({ error: 'Erro ao restaurar etiqueta' });
    }
});

// Registrar impressão (incrementar contador)
router.post('/:id/print', async (req, res) => {
    try {
        const labelId = parseInt(req.params.id);

        if (isNaN(labelId) || labelId <= 0) {
            return res.status(400).json({ error: 'ID de etiqueta inválido' });
        }

        // Verificar se etiqueta existe antes de atualizar
        const existing = await db.get('SELECT id FROM labels WHERE id = ?', [labelId]);
        if (!existing) {
            return res.status(404).json({ error: 'Etiqueta não encontrada' });
        }

        await db.run(
            'UPDATE labels SET print_count = print_count + 1 WHERE id = ?',
            [labelId]
        );

        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, 'print', 'label', labelId, JSON.stringify({ action: 'print' })]
        );

        const label = await db.get('SELECT print_count FROM labels WHERE id = ?', [labelId]);
        res.json({ success: true, print_count: label.print_count });
    } catch (error) {
        console.error('Erro ao registrar impressão:', error);
        res.status(500).json({ error: 'Erro ao registrar impressão' });
    }
});

module.exports = router;
