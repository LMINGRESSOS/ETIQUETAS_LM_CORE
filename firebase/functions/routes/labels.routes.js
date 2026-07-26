const express = require('express');
const router = express.Router();
const authService = require('../auth');
const db = require('../database');

// Todas as rotas requerem autenticaÃ§Ã£o
router.use(authService.authMiddleware.bind(authService));

// Listar todas as etiquetas
router.get('/', async (req, res) => {
    try {
        const { note_type, start_date, end_date, created_by, show_deleted, view, source, status } = req.query;
        let sql = `
      SELECT l.*, u.username as created_by_username,
             du.username as deleted_by_username
      FROM labels l 
      JOIN users u ON l.created_by = u.id 
      LEFT JOIN users du ON l.deleted_by = du.id
      WHERE 1=1
    `;
        const params = [];

        // Filtro de origem removido para permitir leitura de qualquer etiqueta na desmontagem

        // Blocagem, Montagem e Desmontagem: contagem/pesquisa universal (ignora filtro por usuÃ¡rio)
        if (view === 'blocagem') {
            sql += " AND l.deleted_at IS NULL AND (l.status IS NULL OR l.status = '' OR l.status = 'em reutilizacao' OR l.status = 'aguardando' OR l.status = 'montada')";
        } else if (view === 'montagem' || view === 'desmontagem') {
            sql += ' AND l.deleted_at IS NULL';
        } else if (req.user.role !== 'master') {
            // Se nÃ£o for master, esconde as deletadas (agora exibe de todos os usuÃ¡rios)
            sql += ' AND l.deleted_at IS NULL';
        } else {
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

        if (req.query.ids) {
            const idsList = req.query.ids.split(',').filter(id => !isNaN(parseInt(id, 10)));
            if (idsList.length > 0) {
                const placeholders = idsList.map(() => '?').join(',');
                sql += ` AND l.id IN (${placeholders})`;
                params.push(...idsList);
            }
        }

        if (start_date) {
            sql += ' AND DATE(l.generation_datetime) >= DATE(?)';
            params.push(start_date);
        }

        if (end_date) {
            sql += ' AND DATE(l.generation_datetime) <= DATE(?)';
            params.push(end_date);
        }

        if (source) {
            if (source === 'desmontagem') {
                sql += " AND (l.source = 'desmontagem' OR l.source IS NULL OR l.source = '')";
            } else {
                sql += ' AND l.source = ?';
                params.push(source);
            }
        }

        if (status) {
            if (status === 'aguardando') {
                sql += " AND (l.status = 'aguardando' OR l.status IS NULL OR l.status = '')";
            } else {
                sql += ' AND l.status = ?';
                params.push(status);
            }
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

                let labels = await db.all(sql, params);
        
        if (view === 'desmontagem') {
            const montagensRaw = await db.all('SELECT event_name, created_at FROM assemblies');
            const eventDates = {};
            for (const m of montagensRaw) {
                if (m.event_name && m.created_at) {
                    if (!eventDates[m.event_name] || m.created_at > eventDates[m.event_name]) {
                        eventDates[m.event_name] = m.created_at;
                    }
                }
            }
            
            labels = labels.filter(l => {
                let d = l.generation_datetime;
                if (l.event_name && eventDates[l.event_name]) {
                    d = eventDates[l.event_name];
                }
                const dateStr = d ? String(d).split('T')[0] : null;
                if (!dateStr) return true;
                
                if (start_date && dateStr < start_date) return false;
                if (end_date && dateStr > end_date) return false;
                return true;
            });
        }
        
        res.json(labels);
    } catch (error) {
        console.error('Erro ao listar etiquetas:', error);
        res.status(500).json({ error: 'Erro ao listar etiquetas' });
    }
});

// Buscar historico de utilizacao da etiqueta
router.get('/:id/history', async (req, res) => {
    try {
        const { id } = req.params;
        const numericId = parseInt(id, 10);
        
        const logs = await db.all(
            `SELECT a.*, u.username 
             FROM audit_logs a 
             JOIN users u ON a.user_id = u.id 
             WHERE a.entity_type = 'label' AND a.entity_id = ?
             ORDER BY a.timestamp DESC`,
            [numericId]
        );
        
        const history = logs.map((l, index) => {
            let desc = l.action;
            let barcode = null;
            try {
                if (l.changes && l.changes.startsWith('{')) {
                    const d = JSON.parse(l.changes);
                    if (d.reason) desc = d.reason + (d.old_event ? ` (${d.old_event} -> ${d.new_event})` : '');
                    else if (d.event_name) desc = `Montada em: ${d.event_name}`;
                    
                    if (d.code) barcode = d.code;
                }
            } catch(e) {}
            
            if (!barcode && (l.action === 'create' || l.action === 'recreate')) {
                const tsDate = new Date(l.timestamp);
                const pad = (n) => String(n).padStart(2, '0');
                const day = pad(tsDate.getDate());
                const month = pad(tsDate.getMonth() + 1);
                const year = String(tsDate.getFullYear()).slice(-2);
                const hours = pad(tsDate.getHours());
                const minutes = pad(tsDate.getMinutes());
                const seconds = pad(tsDate.getSeconds());
                const tsStr = `${day}${month}${year}${hours}${minutes}${seconds}`;
                barcode = `${numericId}U${l.user_id}${tsStr}`;
            }
            
            return {
                action: desc,
                barcode: barcode,
                date: l.timestamp,
                username: l.username,
                current: index === 0
            };
        });
        
        // Pegar o código atual direto da tabela labels
        const currentLabel = await db.get('SELECT code FROM labels WHERE id = ?', [numericId]);
        const currentCode = currentLabel ? currentLabel.code : null;

        res.json({ currentCode, logs: history });
    } catch (error) {
        console.error('Erro ao buscar historico:', error);
        res.status(500).json({ error: 'Erro ao buscar historico' });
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
            return res.status(404).json({ error: 'Etiqueta nÃ£o encontrada' });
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
        const { note_type, generation_datetime, room_time, time_matches, barcode_data, event_name, quantity, source } = req.body;
        const labelSource = source === 'etiqueta' ? 'etiqueta' : 'desmontagem';

        if (!note_type || !generation_datetime || time_matches === undefined) {
            return res.status(400).json({
                error: 'note_type, generation_datetime e time_matches sÃ£o obrigatÃ³rios'
            });
        }

        if (note_type && !['2', '5', '10', 'bloco', 'moedas', 'moedas_miudas'].includes(note_type)) {
            return res.status(400).json({
                error: 'note_type deve ser 2, 5, 10, bloco, moedas ou moedas_miudas'
            });
        }
        
        const qty = quantity ? parseInt(quantity, 10) : 1;
        if (isNaN(qty) || qty < 1 || qty > 100) {
            return res.status(400).json({ error: 'Quantidade invÃ¡lida (deve ser entre 1 e 100)' });
        }

        const userId = req.user.id;
        const genDate = new Date(generation_datetime);
        const pad = (n) => String(n).padStart(2, '0');
        const day = pad(genDate.getDate());
        const month = pad(genDate.getMonth() + 1);
        const year = String(genDate.getFullYear()).slice(-2);
        const hours = pad(genDate.getHours());
        const minutes = pad(genDate.getMinutes());
        
        const consumedLabels = await db.all(
            `SELECT id FROM labels WHERE status = 'consumida' AND note_type = ? LIMIT ${qty}`,
            [note_type]
        );
        const consumedIds = consumedLabels.map(l => l.id);
        const recycleCount = consumedIds.length;
        const newInsertCount = qty - recycleCount;
        
        const createdLabels = [];

        // 1. Reciclar etiquetas consumidas — SEQUENCIAL para evitar race condition
        for (let i = 0; i < recycleCount; i++) {
            let labelId = consumedIds[i];
            const seconds = pad(new Date().getSeconds());
            const timestamp = `${day}${month}${year}${hours}${minutes}${seconds}`;

            // Re-verificar que a etiqueta ainda esta consumida (protecao contra race condition)
            const check = await db.get('SELECT id, status, event_name FROM labels WHERE id = ? AND status = ?', [labelId, 'consumida']);
            if (!check) {
                // Ja foi reciclada por outra requisicao simultanea — pular e criar nova no lugar
                const sec2 = pad(new Date().getSeconds());
                const ts2 = `${day}${month}${year}${hours}${minutes}${sec2}`;
                const tempCode = `TEMP-${Date.now()}-${Math.random()}`;
                const result = await db.run(
                    `INSERT INTO labels (created_by, note_type, generation_datetime, room_time, time_matches, barcode_data, code, print_count, event_name, source)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [req.user.id, note_type, generation_datetime, room_time || null, time_matches, barcode_data || null, tempCode, 1, event_name || null, labelSource]
                );
                const newId = result.id || result.lastID;
                const newCode = `${newId}U${userId}${ts2}`;
                await db.run('UPDATE labels SET code = ? WHERE id = ?', [newCode, newId]);
                await db.run(
                    'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                    [req.user.id, 'create', 'label', newId, JSON.stringify({ note_type, generation_datetime, time_matches, event_name: event_name || null, fallback_from_race: true, code: newCode })]
                );
                let createdLabel = await db.get(
                    `SELECT l.*, u.username as created_by_username FROM labels l JOIN users u ON l.created_by = u.id WHERE l.id = ?`,
                    [newId]
                );
                if (!createdLabel) createdLabel = { id: newId, created_by: req.user.id, created_by_username: req.user.username, note_type, generation_datetime, room_time: room_time || null, time_matches, code: newCode, print_count: 1, event_name: event_name || null, deleted_at: null, status: 'aguardando' };
                createdLabels.push(createdLabel);
                continue;
            }

            const finalCode = `${labelId}U${userId}${timestamp}`;

            await db.run(
                `UPDATE labels SET 
                    status = 'aguardando', 
                    generation_datetime = ?, 
                    room_time = ?, 
                    time_matches = ?, 
                    barcode_data = ?, 
                    code = ?, 
                    print_count = 1, 
                    event_name = ?, 
                    source = ?,
                    created_by = ?
                 WHERE id = ?`,
                [generation_datetime, room_time || null, time_matches, barcode_data || null, finalCode, event_name || null, labelSource, req.user.id, labelId]
            );

            // Registrar log
            await db.run(
                'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                [req.user.id, 'recreate', 'label', labelId, JSON.stringify({ reason: 'Reciclagem automática', note_type, old_event: check.event_name || 'Sem evento', new_event: event_name || 'Sem evento', code: finalCode })]
            );

            let createdLabel = await db.get(
                `SELECT l.*, u.username as created_by_username
                 FROM labels l
                 JOIN users u ON l.created_by = u.id
                 WHERE l.id = ?`,
                [labelId]
            );

            if (!createdLabel) {
                createdLabel = {
                    id: labelId,
                    created_by: req.user.id,
                    created_by_username: req.user.username,
                    note_type,
                    generation_datetime,
                    room_time: room_time || null,
                    time_matches,
                    barcode_data: barcode_data || null,
                    code: finalCode,
                    print_count: 1,
                    event_name: event_name || null,
                    deleted_at: null,
                    status: 'aguardando'
                };
            }

            createdLabels.push(createdLabel);
        }

        // 2. Inserir novas etiquetas se a cota ainda nao foi atingida
        for (let i = 0; i < newInsertCount; i++) {
            const seconds = pad(new Date().getSeconds());
            const timestamp = `${day}${month}${year}${hours}${minutes}${seconds}`;
            const tempCode = `TEMP-${Date.now()}-${Math.random()}`;

            const result = await db.run(
                `INSERT INTO labels (created_by, note_type, generation_datetime, room_time, time_matches, barcode_data, code, print_count, event_name, source)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [req.user.id, note_type, generation_datetime, room_time || null, time_matches, barcode_data || null, tempCode, 1, event_name || null, labelSource]
            );

            const labelId = result.id || result.lastID;
            const finalCode = `${labelId}U${userId}${timestamp}`;

            await db.run('UPDATE labels SET code = ? WHERE id = ?', [finalCode, labelId]);

            // Registrar log
            await db.run(
                'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                [req.user.id, 'create', 'label', labelId, JSON.stringify({ note_type, generation_datetime, time_matches, event_name: event_name || null, mass_creation: qty > 1 })]
            );

            let createdLabel = await db.get(
                `SELECT l.*, u.username as created_by_username
                 FROM labels l
                 JOIN users u ON l.created_by = u.id
                 WHERE l.id = ?`,
                [labelId]
            );

            if (!createdLabel) {
                createdLabel = {
                    id: labelId,
                    created_by: req.user.id,
                    created_by_username: req.user.username,
                    note_type,
                    generation_datetime,
                    room_time: room_time || null,
                    time_matches,
                    barcode_data: barcode_data || null,
                    code: finalCode,
                    print_count: 1,
                    event_name: event_name || null,
                    deleted_at: null,
                    status: 'aguardando'
                };
            }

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

        // Retornar label atualizado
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

// Deletar etiqueta
router.delete('/:id', async (req, res) => {
    try {
        const labelId = parseInt(req.params.id);
        const { reason } = req.body;

        if (req.user.role === 'master') {
            const result = await db.run('DELETE FROM labels WHERE id = ?', [labelId]);
            if (result.changes === 0) {
                return res.status(404).json({ error: 'Etiqueta nÃ£o encontrada' });
            }
            await db.run(
                'INSERT INTO audit_logs (user_id, action, entity_type, entity_id) VALUES (?, ?, ?, ?)',
                [req.user.id, 'delete', 'label', labelId]
            );
        } else {
            if (!reason || reason.trim() === '') {
                return res.status(400).json({ error: 'Justificativa Ã© obrigatÃ³ria para exclusÃ£o' });
            }

            const label = await db.get('SELECT * FROM labels WHERE id = ? AND created_by = ?', [labelId, req.user.id]);
            if (!label) {
                return res.status(404).json({ error: 'Etiqueta nÃ£o encontrada ou sem permissÃ£o' });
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
            return res.status(404).json({ error: 'Etiqueta nÃ£o encontrada' });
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

// Registrar impressÃ£o
router.post('/:id/print', async (req, res) => {
    try {
        const labelId = parseInt(req.params.id);

        const result = await db.run(
            'UPDATE labels SET print_count = print_count + 1 WHERE id = ?',
            [labelId]
        );

        if (result.changes === 0) {
            return res.status(404).json({ error: 'Etiqueta nÃ£o encontrada' });
        }

        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, 'print', 'label', labelId, JSON.stringify({ action: 'print' })]
        );

        const label = await db.get('SELECT print_count FROM labels WHERE id = ?', [labelId]);
        res.json({ success: true, print_count: label.print_count });
    } catch (error) {
        console.error('Erro ao registrar impressÃ£o:', error);
        res.status(500).json({ error: 'Erro ao registrar impressÃ£o' });
    }
});

module.exports = router;



