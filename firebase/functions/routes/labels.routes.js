const express = require('express');
const router = express.Router();
const authService = require('../auth');
const db = require('../database');
const admin = require('firebase-admin');
const firestore = admin.firestore();

// === Proteções contra criação duplicada (persistentes no Firestore) ===
const IDEMPOTENCY_TTL_MS = 60000; // 60 segundos
const COOLDOWN_MS = 5000; // 5 segundos

async function checkIdempotency(key) {
    if (!key) return false; // Sem key = não verificar
    const docRef = firestore.collection('_idempotency_keys').doc(key);
    const doc = await docRef.get();
    if (doc.exists) {
        const data = doc.data();
        // Verificar se ainda está dentro do TTL
        if (data.created_at && data.created_at.toDate) {
            const elapsed = Date.now() - data.created_at.toDate().getTime();
            if (elapsed < IDEMPOTENCY_TTL_MS) {
                return true; // DUPLICATA
            }
        } else {
            return true; // Existe mas sem timestamp = considerar duplicata
        }
    }
    // Registrar a key
    await docRef.set({ created_at: admin.firestore.FieldValue.serverTimestamp() });
    return false;
}

async function checkCooldown(userId, noteType) {
    const key = `${userId}_${noteType}`;
    const docRef = firestore.collection('_cooldowns').doc(key);
    const doc = await docRef.get();
    if (doc.exists) {
        const data = doc.data();
        if (data.last_creation && data.last_creation.toDate) {
            const elapsed = Date.now() - data.last_creation.toDate().getTime();
            if (elapsed < COOLDOWN_MS) {
                return Math.ceil((COOLDOWN_MS - elapsed) / 1000); // Segundos restantes
            }
        }
    }
    return 0; // Sem cooldown
}

async function setCooldown(userId, noteType) {
    const key = `${userId}_${noteType}`;
    await firestore.collection('_cooldowns').doc(key).set({
        last_creation: admin.firestore.FieldValue.serverTimestamp()
    });
}

// Todas as rotas requerem autenticação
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

        // Blocagem, Montagem e Desmontagem: contagem/pesquisa universal (ignora filtro por usuário)
        if (view === 'blocagem') {
            sql += " AND l.deleted_at IS NULL AND (l.status IS NULL OR l.status = '' OR l.status = 'em reutilizacao' OR l.status = 'aguardando' OR l.status = 'montada')";
        } else if (view === 'montagem' || view === 'desmontagem') {
            sql += ' AND l.deleted_at IS NULL';
        } else if (req.user.role !== 'master') {
            // Se não for master, esconde as deletadas (agora exibe de todos os usuários)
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

        if (req.query.exact_code) {
            sql += ' AND l.code = ?';
            params.push(req.query.exact_code);
        }

        if (start_date && !req.query.search) {
            sql += ' AND l.generation_datetime >= ?';
            params.push(start_date + 'T00:00:00');
        }

        if (end_date && !req.query.search) {
            sql += ' AND l.generation_datetime <= ?';
            params.push(end_date + 'T23:59:59');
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
        // Quando há filtro de data, ordenar por generation_datetime para que etiquetas
        // recicladas (created_at antigo mas generation_datetime novo) apareçam corretamente
        if ((start_date || end_date) && !req.query.search) {
            sql += ' ORDER BY l.generation_datetime DESC';
        } else {
            sql += ' ORDER BY l.created_at DESC';
        }

        if (!req.query.ids && !start_date && !end_date) {
            sql += ' LIMIT 250';
        }

        let labels = await db.all(sql, params);
        
        if (view === 'desmontagem') {
            const uniqueEventIds = [...new Set(labels.map(l => l.event_id).filter(Boolean))];
            const uniqueEventNames = [...new Set(labels.map(l => l.event_name).filter(Boolean))];
            
            const eventDates = {};
            
            const fetchAssemblies = async (keys, field) => {
                for (let i = 0; i < keys.length; i += 30) {
                    const chunk = keys.slice(i, i + 30);
                    const placeholders = chunk.map(() => '?').join(',');
                    const montagens = await db.all(`SELECT event_name, event_id, created_at FROM assemblies WHERE ${field} IN (${placeholders})`, chunk);
                    for (const m of montagens) {
                        const key = m.event_id || m.event_name; // Store by preferred key (event_id if available)
                        if (key && m.created_at) {
                            if (!eventDates[key] || m.created_at > eventDates[key]) {
                                eventDates[key] = m.created_at;
                            }
                        }
                        // Also store by the specific queried field to ensure matching works
                        if (m[field] && m.created_at) {
                            if (!eventDates[m[field]] || m.created_at > eventDates[m[field]]) {
                                eventDates[m[field]] = m.created_at;
                            }
                        }
                    }
                }
            };
            
            if (uniqueEventIds.length > 0) await fetchAssemblies(uniqueEventIds, 'event_id');
            if (uniqueEventNames.length > 0) await fetchAssemblies(uniqueEventNames, 'event_name');
            
            labels = labels.filter(l => {
                let d = l.generation_datetime;
                const matchKey = l.event_id || l.event_name;
                if (matchKey && eventDates[matchKey]) {
                    d = eventDates[matchKey];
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
        const { note_type, generation_datetime, room_time, time_matches, barcode_data, event_name, quantity, source, idempotency_key } = req.body;
        const labelSource = source === 'etiqueta' ? 'etiqueta' : 'desmontagem';

        // === Verificação de idempotência (PERSISTENTE no Firestore) ===
        if (idempotency_key) {
            const isDuplicate = await checkIdempotency(idempotency_key);
            if (isDuplicate) {
                console.warn(`[IDEMPOTENCY] Requisição duplicada bloqueada: ${idempotency_key} (user: ${req.user.id})`);
                return res.status(409).json({ error: 'Requisição duplicada detectada. Etiqueta já foi criada.' });
            }
        }

        // === Cooldown por usuário + tipo (PERSISTENTE no Firestore) ===
        const cooldownRemaining = await checkCooldown(req.user.id, note_type);
        if (cooldownRemaining > 0) {
            console.warn(`[COOLDOWN] Criação bloqueada por cooldown: ${req.user.id}:${note_type} (${cooldownRemaining}s restantes)`);
            return res.status(429).json({ error: `Aguarde ${cooldownRemaining} segundo(s) antes de criar outra etiqueta do mesmo tipo.` });
        }

        if (!note_type || !generation_datetime || time_matches === undefined) {
            return res.status(400).json({
                error: 'note_type, generation_datetime e time_matches são obrigatórios'
            });
        }

        if (note_type && !['2', '5', '10', 'bloco', 'moedas', 'moedas_miudas'].includes(note_type)) {
            return res.status(400).json({
                error: 'note_type deve ser 2, 5, 10, bloco, moedas ou moedas_miudas'
            });
        }
        
        const qty = quantity ? parseInt(quantity, 10) : 1;
        if (isNaN(qty) || qty < 1 || qty > 30) {
            return res.status(400).json({ error: 'Quantidade inválida (deve ser entre 1 e 30)' });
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
            `SELECT id FROM labels WHERE status = ? AND note_type = ? AND deleted_at IS NULL LIMIT ${qty}`,
            ['consumida', note_type]
        );
        const consumedIds = consumedLabels.map(l => l.id);
        const recycleCount = consumedIds.length;
        let newInsertCount = qty - recycleCount;
        
        const createdLabels = [];

        // 1. Reciclar etiquetas consumidas
        if (recycleCount > 0) {
            const placeholders = consumedIds.map(() => '?').join(',');
            const checks = await db.all(`SELECT id, status, event_name FROM labels WHERE id IN (${placeholders}) AND status = ?`, [...consumedIds, 'consumida']);
            const validIds = checks.map(c => c.id);
            const invalidCount = recycleCount - validIds.length;
            
            const updates = [];
            const logs = [];
            
            for (const check of checks) {
                const labelId = check.id;
                const seconds = pad(new Date().getSeconds());
                const timestamp = `${day}${month}${year}${hours}${minutes}${seconds}`;
                const finalCode = `${labelId}U${userId}${timestamp}`;
                
                // WHERE inclui status='consumida' para atomicidade:
                // se outra requisição já reciclou esta etiqueta, o UPDATE não altera nada
                updates.push(db.run(
                    `UPDATE labels SET 
                        status = ?, 
                        generation_datetime = ?, 
                        room_time = ?, 
                        time_matches = ?, 
                        barcode_data = ?, 
                        code = ?, 
                        print_count = ?, 
                        event_name = ?, 
                        source = ?,
                        created_by = ?,
                        deleted_at = ?,
                        deleted_by = ?,
                        deletion_reason = ?
                     WHERE id = ? AND status = ?`,
                    ['aguardando', generation_datetime, room_time || null, time_matches, barcode_data || null, finalCode, 1, event_name || null, labelSource, req.user.id, null, null, null, labelId, 'consumida']
                ));
                
                logs.push(db.run(
                    'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                    [req.user.id, 'recreate', 'label', labelId, JSON.stringify({ reason: 'Reciclagem automática', note_type, old_event: check.event_name || 'Sem evento', new_event: event_name || 'Sem evento', code: finalCode })]
                ));
            }
            
            await Promise.all([...updates, ...logs]);
            
            if (validIds.length > 0) {
                const validPlaceholders = validIds.map(() => '?').join(',');
                const recycledLabels = await db.all(
                    `SELECT l.*, u.username as created_by_username
                     FROM labels l
                     JOIN users u ON l.created_by = u.id
                     WHERE l.id IN (${validPlaceholders})`,
                    validIds
                );
                createdLabels.push(...recycledLabels);
            }
            
            newInsertCount += invalidCount;
        }

        // 2. Inserir novas etiquetas se a cota ainda nao foi atingida
        if (newInsertCount > 0) {
            const inserts = [];
            for (let i = 0; i < newInsertCount; i++) {
                const tempCode = `TEMP-${Date.now()}-${Math.random()}`;
                inserts.push(db.run(
                    `INSERT INTO labels (created_by, note_type, generation_datetime, room_time, time_matches, barcode_data, code, print_count, event_name, source)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [req.user.id, note_type, generation_datetime, room_time || null, time_matches, barcode_data || null, tempCode, 1, event_name || null, labelSource]
                ));
            }
            
            const results = await Promise.all(inserts);
            const insertedIds = results.map(r => r.id || r.lastID);
            
            const updates = [];
            const logs = [];
            for (const labelId of insertedIds) {
                const seconds = pad(new Date().getSeconds());
                const timestamp = `${day}${month}${year}${hours}${minutes}${seconds}`;
                const finalCode = `${labelId}U${userId}${timestamp}`;
                
                updates.push(db.run('UPDATE labels SET code = ? WHERE id = ?', [finalCode, labelId]));
                logs.push(db.run(
                    'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                    [req.user.id, 'create', 'label', labelId, JSON.stringify({ note_type, generation_datetime, time_matches, event_name: event_name || null, mass_creation: qty > 1 })]
                ));
            }
            
            await Promise.all([...updates, ...logs]);
            
            const placeholders = insertedIds.map(() => '?').join(',');
            const newLabels = await db.all(
                `SELECT l.*, u.username as created_by_username
                 FROM labels l
                 JOIN users u ON l.created_by = u.id
                 WHERE l.id IN (${placeholders})`,
                insertedIds
            );
            createdLabels.push(...newLabels);
        }

        // Registrar cooldown após criação bem-sucedida (PERSISTENTE no Firestore)
        await setCooldown(req.user.id, note_type);

        // Invalidar cache de blocagem para refletir novas etiquetas
        const currentMonth = new Date().toISOString().slice(0, 7);
        db.invalidateCache(`blocagem_status_${currentMonth}`).catch(() => {});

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

// Expirar etiquetas montadas há mais de 1 mês → "em reutilizacao"
router.post('/expire-mounted', async (req, res) => {
    try {
        const oneMonthAgo = new Date();
        oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
        const cutoff = oneMonthAgo.toISOString().slice(0, 19);

        // Buscar etiquetas montadas com updated_at (ou created_at) há mais de 1 mês
        const staleLabels = await db.all(
            `SELECT id, event_name FROM labels WHERE status = ? AND deleted_at IS NULL`,
            ['montada']
        );

        // Filtrar por data (updated_at ou created_at mais antiga que 1 mês)
        const toExpire = [];
        for (const label of staleLabels) {
            const labelDate = label.updated_at || label.created_at || '';
            if (labelDate && labelDate < cutoff) {
                toExpire.push(label);
            }
        }

        let updatedCount = 0;
        for (const label of toExpire) {
            await db.run(
                'UPDATE labels SET status = ? WHERE id = ?',
                ['em reutilizacao', label.id]
            );
            await db.run(
                'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                ['system', 'update', 'label', label.id, JSON.stringify({ status_change: 'montada → em reutilizacao', reason: 'montada há mais de 1 mês' })]
            );
            updatedCount++;
        }

        res.json({
            success: true,
            total_montadas: staleLabels.length,
            expired: updatedCount,
            labels: toExpire.map(l => ({ id: l.id, event_name: l.event_name }))
        });
    } catch (error) {
        console.error('Erro ao expirar etiquetas montadas:', error);
        res.status(500).json({ error: 'Erro ao expirar etiquetas montadas' });
    }
});

module.exports = router;



