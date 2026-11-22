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
    // create() é atômico: falha se o doc já existir (evita corrida entre requisições simultâneas com a mesma key)
    try {
        await docRef.create({ created_at: admin.firestore.FieldValue.serverTimestamp() });
        return false;
    } catch (e) {
        const alreadyExists = e && (e.code === 6 || /already exists/i.test(String(e.message || '')));
        if (!alreadyExists) throw e;
    }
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
        const isScannerLookup = (view === 'montagem') || (view === 'desmontagem' && (req.query.ids || req.query.exact_code));
        // LEFT JOIN em users: com JOIN interno, etiquetas de usuários ausentes do cache de users (30 min) sumiam da listagem
        // Para o scanner (view=montagem ou lookup direto na desmontagem), projetar apenas campos essenciais sem JOIN em users
        let sql = isScannerLookup
            ? `
      SELECT l.id, l.code, l.note_type, l.status, l.event_id, l.event_name, l.deleted_at, l.generation_datetime, l.created_at
      FROM labels l
      WHERE 1=1
    `
            : (view === 'etiqueta_gestao'
                ? `
      SELECT l.id, l.code, l.note_type, l.status, l.event_id, l.event_name,
             l.generation_datetime, l.room_time, l.time_matches, l.created_by,
             l.deleted_by, l.deleted_at, l.deletion_reason, l.print_count,
             l.source, l.created_at, l.updated_at,
             u.username as created_by_username,
             du.username as deleted_by_username
      FROM labels l
      LEFT JOIN users u ON l.created_by = u.id
      LEFT JOIN users du ON l.deleted_by = du.id
      WHERE 1=1
    `
                : `
      SELECT l.*, u.username as created_by_username,
             du.username as deleted_by_username
      FROM labels l 
      LEFT JOIN users u ON l.created_by = u.id 
      LEFT JOIN users du ON l.deleted_by = du.id
      WHERE 1=1
    `);
        const params = [];
        // Com filtro de data, o único filtro nativo deve ser o range em generation_datetime:
        // igualdade + range em campos diferentes exige índice composto (inexistente) e o adaptador
        // cai no fallback limitado a 1000 docs arbitrários. Nesses casos os demais filtros são aplicados em memória.
        // Com filtro de data (exceto em view=desmontagem, cujo filtro de data usa a data da montagem),
        // o único filtro nativo deve ser o range em generation_datetime.
        const hasDateRange = !!((start_date || end_date) && !req.query.search && view !== 'desmontagem');
        const postFilters = [];

        // Filtro de origem removido para permitir leitura de qualquer etiqueta na desmontagem

        // Blocagem, Montagem e Desmontagem: contagem/pesquisa universal (ignora filtro por usuário)
        // OBS: o adaptador só entende grupos OR com placeholders "?"; null/undefined/'' cobrem status ausente
        if (view === 'blocagem') {
            sql += ' AND l.deleted_at IS NULL AND (l.status = ? OR l.status = ? OR l.status = ? OR l.status = ? OR l.status = ? OR l.status = ?)';
            params.push(null, undefined, '', 'em reutilizacao', 'aguardando', 'montada');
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
                if (hasDateRange) {
                    postFilters.push(l => String(l.created_by) === String(created_by));
                } else {
                    // created_by é gravado como número (id do usuário); query string chega como texto
                    sql += ' AND l.created_by = ?';
                    params.push(/^\d+$/.test(String(created_by)) ? Number(created_by) : created_by);
                }
            }
        }

        if (note_type) {
            if (hasDateRange) {
                postFilters.push(l => String(l.note_type) === String(note_type));
            } else {
                sql += ' AND l.note_type = ?';
                params.push(note_type);
            }
        }

        if (req.query.ids) {
            const idsList = req.query.ids.split(',').filter(id => !isNaN(parseInt(id, 10)));
            if (idsList.length > 0) {
                if (hasDateRange) {
                    const idsSet = new Set(idsList.map(id => String(parseInt(id, 10))));
                    postFilters.push(l => idsSet.has(String(l.id)));
                } else {
                    const placeholders = idsList.map(() => '?').join(',');
                    sql += ` AND l.id IN (${placeholders})`;
                    params.push(...idsList);
                }
            }
        }

        if (req.query.exact_code) {
            if (hasDateRange) {
                const exactCode = String(req.query.exact_code);
                postFilters.push(l => String(l.code) === exactCode);
            } else {
                sql += ' AND l.code = ?';
                params.push(req.query.exact_code);
            }
        }

        // Limites inclusivos: "YYYY-MM-DD" <= qualquer "YYYY-MM-DDTHH:MM[:SS]" do dia;
        // Em view === 'desmontagem', o filtro de data é aplicado mais abaixo pela data da montagem (eventDates).
        if (start_date && !req.query.search && view !== 'desmontagem') {
            sql += ' AND l.generation_datetime >= ?';
            params.push(String(start_date).slice(0, 10));
        }

        if (end_date && !req.query.search && view !== 'desmontagem') {
            sql += ' AND l.generation_datetime <= ?';
            params.push(String(end_date).slice(0, 10) + 'T23:59:59.999Z');
        }

        if (source) {
            if (source === 'desmontagem') {
                sql += ' AND (l.source = ? OR l.source = ? OR l.source = ? OR l.source = ?)';
                params.push('desmontagem', null, undefined, '');
            } else if (hasDateRange) {
                postFilters.push(l => String(l.source) === String(source));
            } else {
                sql += ' AND l.source = ?';
                params.push(source);
            }
        }

        if (status) {
            if (status === 'aguardando') {
                sql += ' AND (l.status = ? OR l.status = ? OR l.status = ? OR l.status = ?)';
                params.push('aguardando', null, undefined, '');
            } else if (hasDateRange) {
                postFilters.push(l => String(l.status) === String(status));
            } else {
                sql += ' AND l.status = ?';
                params.push(status);
            }
        }

        if (req.query.search) {
            // O adaptador não suporta LIKE dentro de grupos OR (só considera o primeiro LIKE),
            // então a busca é aplicada em memória (sem LIMIT, ver abaixo)
            const search = String(req.query.search);
            const searchLower = search.toLowerCase();
            const isNumeric = /^\d+$/.test(search);
            const contains = (v) => v !== null && v !== undefined && String(v).toLowerCase().includes(searchLower);

            if (isNumeric) {
                postFilters.push(l => String(l.id) === search || contains(l.code));
            } else {
                postFilters.push(l => contains(l.code) || contains(l.event_name));
            }
        }
        // Quando há filtro de data, ordenar por generation_datetime para que etiquetas
        // recicladas (created_at antigo mas generation_datetime novo) apareçam corretamente
        if (!isScannerLookup && !req.query.ids && !req.query.exact_code) {
            if (((start_date || end_date) && !req.query.search) || view === 'etiqueta_gestao') {
                sql += ' ORDER BY l.generation_datetime DESC';
            } else {
                sql += ' ORDER BY l.created_at DESC';
            }
        }

        if (!isScannerLookup && view !== 'etiqueta_gestao' && !req.query.ids && !req.query.exact_code && !start_date && !end_date && !req.query.search) {
            sql += ' LIMIT 250';
        }

        let labels = await db.all(sql, params);

        if (postFilters.length > 0) {
            labels = labels.filter(l => postFilters.every(f => f(l)));
        }
        
        if (view === 'desmontagem' && (start_date || end_date)) {
            const uniqueEventIds = [...new Set(labels.map(l => l.event_id).filter(Boolean))];
            const uniqueEventNames = [...new Set(labels.filter(l => !l.event_id && l.event_name).map(l => l.event_name))];
            
            const eventDates = {};
            
            const fetchAssemblies = async (keys, field) => {
                for (let i = 0; i < keys.length; i += 30) {
                    const chunk = keys.slice(i, i + 30);
                    const placeholders = chunk.map(() => '?').join(',');
                    const montagens = await db.all(`SELECT event_name, event_id, created_at FROM assemblies WHERE ${field} IN (${placeholders})`, chunk);
                    for (const m of montagens) {
                        if (field === 'event_id' && m.event_id && m.created_at) {
                            if (!eventDates[m.event_id] || m.created_at > eventDates[m.event_id]) {
                                eventDates[m.event_id] = m.created_at;
                            }
                        } else if (field === 'event_name' && !m.event_id && m.event_name && m.created_at) {
                            const nameKey = `name:${m.event_name}`;
                            if (!eventDates[nameKey] || m.created_at > eventDates[nameKey]) {
                                eventDates[nameKey] = m.created_at;
                            }
                        }
                    }
                }
            };
            
            if (uniqueEventIds.length > 0) await fetchAssemblies(uniqueEventIds, 'event_id');
            if (uniqueEventNames.length > 0) await fetchAssemblies(uniqueEventNames, 'event_name');
            
            const toBrtDateStr = (val) => {
                if (!val) return null;
                const s = String(val).trim();
                if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
                // Se for ISO local sem Z (ex: generation_datetime '2026-08-15T14:30'), pegar os 10 primeiros caracteres
                if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s)) return s.slice(0, 10);
                const dt = new Date(s);
                if (isNaN(dt.getTime())) return s.split('T')[0];
                return new Date(dt.getTime() - 3 * 60 * 60 * 1000).toISOString().split('T')[0];
            };

            labels = labels.filter(l => {
                let d = l.generation_datetime;
                const matchKey = l.event_id ? l.event_id : (l.event_name ? `name:${l.event_name}` : null);
                if (matchKey && eventDates[matchKey]) {
                    d = eventDates[matchKey];
                }
                const dateStr = toBrtDateStr(d);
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
             WHERE a.entity_type = ? AND a.entity_id = ?
             ORDER BY a.timestamp DESC`,
            ['label', numericId]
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
       LEFT JOIN users u ON l.created_by = u.id 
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
        const { note_type, generation_datetime, room_time, time_matches, barcode_data, event_name, event_id, quantity, source, idempotency_key } = req.body;
        const labelSource = source === 'etiqueta' ? 'etiqueta' : 'desmontagem';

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

        // === Verificação de idempotência (PERSISTENTE no Firestore) ===
        // Feita após cooldown/validação: assim um 429/400 não "queima" a key e o retry do mesmo modal não recebe 409 falso
        if (idempotency_key) {
            const isDuplicate = await checkIdempotency(idempotency_key);
            if (isDuplicate) {
                console.warn(`[IDEMPOTENCY] Requisição duplicada bloqueada: ${idempotency_key} (user: ${req.user.id})`);
                return res.status(409).json({ error: 'Requisição duplicada detectada. Etiqueta já foi criada.' });
            }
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
            
            // Transação por etiqueta: relê o status dentro da transação e só recicla se ainda estiver 'consumida'
            // (o UPDATE do adaptador não é atômico — duas requisições simultâneas reciclavam a mesma etiqueta)
            const recycleResults = await Promise.all(checks.map(async (check) => {
                const labelId = check.id;
                const seconds = pad(new Date().getSeconds());
                const timestamp = `${day}${month}${year}${hours}${minutes}${seconds}`;
                const finalCode = `${labelId}U${userId}${timestamp}`;

                const recycled = await firestore.runTransaction(async (t) => {
                    const snap = await t.get(firestore.collection('labels').where('_numericId', '==', labelId).limit(1));
                    if (snap.empty) return false;
                    const docSnap = snap.docs[0];
                    const current = docSnap.data();
                    if (current.status !== 'consumida') return false;
                    if (current.deleted_at !== null && current.deleted_at !== undefined) return false;
                    t.update(docSnap.ref, {
                        status: 'aguardando',
                        generation_datetime: generation_datetime,
                        room_time: room_time || null,
                        time_matches: time_matches,
                        barcode_data: barcode_data || null,
                        code: finalCode,
                        print_count: 1,
                        event_name: event_name || null,
                        event_id: (event_name && event_id) ? event_id : null,
                        source: labelSource,
                        created_by: req.user.id,
                        updated_at: admin.firestore.FieldValue.serverTimestamp(),
                        deleted_at: null,
                        deleted_by: null,
                        deletion_reason: null
                    });
                    return true;
                });

                if (recycled) {
                    await db.run(
                        'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                        [req.user.id, 'recreate', 'label', labelId, JSON.stringify({ reason: 'Reciclagem automática', note_type, old_event: check.event_name || 'Sem evento', new_event: event_name || 'Sem evento', code: finalCode })]
                    );
                }
                return recycled ? labelId : null;
            }));

            const validIds = recycleResults.filter(id => id !== null);
            const invalidCount = recycleCount - validIds.length;
            
            if (validIds.length > 0) {
                const validPlaceholders = validIds.map(() => '?').join(',');
                const recycledLabels = await db.all(
                    `SELECT l.*, u.username as created_by_username
                     FROM labels l
                     LEFT JOIN users u ON l.created_by = u.id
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
                    `INSERT INTO labels (created_by, note_type, generation_datetime, room_time, time_matches, barcode_data, code, print_count, event_name, event_id, source)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [req.user.id, note_type, generation_datetime, room_time || null, time_matches, barcode_data || null, tempCode, 1, event_name || null, (event_name && event_id) ? event_id : null, labelSource]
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
                    [req.user.id, 'create', 'label', labelId, JSON.stringify({ note_type, generation_datetime, time_matches, event_name: event_name || null, code: finalCode, mass_creation: qty > 1 })]
                ));
            }
            
            await Promise.all([...updates, ...logs]);
            
            const placeholders = insertedIds.map(() => '?').join(',');
            const newLabels = await db.all(
                `SELECT l.*, u.username as created_by_username
                 FROM labels l
                 LEFT JOIN users u ON l.created_by = u.id
                 WHERE l.id IN (${placeholders})`,
                insertedIds
            );
            createdLabels.push(...newLabels);
        }

        // Registrar cooldown após criação bem-sucedida (PERSISTENTE no Firestore)
        await setCooldown(req.user.id, note_type);

        // Invalidar cache de blocagem para refletir novas etiquetas
        // Mesmo formato de mês do blocagem.routes.js (horário de Brasília, não UTC)
        const currentMonth = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 7);
        db.invalidateCache(`blocagem_status_${currentMonth}`).catch(() => {});

        res.status(201).json({ success: true, labelId: createdLabels[0] ? createdLabels[0].id : null, label: createdLabels[0] || null, labels: createdLabels });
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

        // room_time ausente no body: manter o valor atual (undefined é rejeitado pelo Firestore); null explícito limpa
        const roomTimeValue = room_time === undefined
            ? (originalLabel.room_time === undefined ? null : originalLabel.room_time)
            : room_time;

        const result = await db.run(
            `UPDATE labels 
       SET note_type = COALESCE(?, note_type),
           room_time = ?,
           time_matches = COALESCE(?, time_matches),
           barcode_data = COALESCE(?, barcode_data),
           status = COALESCE(?, status),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
            [note_type, roomTimeValue, time_matches, barcode_data, status || null, labelId]
        );

        if (result.changes === 0) {
            return res.status(404).json({ error: 'Etiqueta não encontrada' });
        }

        const changes = {};
        if (note_type && note_type !== originalLabel.note_type) changes.note_type = { from: originalLabel.note_type, to: note_type };
        if (room_time !== undefined && room_time !== originalLabel.room_time) changes.room_time = { from: originalLabel.room_time, to: room_time };
        if (time_matches !== undefined && time_matches !== originalLabel.time_matches) changes.time_matches = { from: originalLabel.time_matches, to: time_matches };
        if (status && status !== originalLabel.status) changes.status = { from: originalLabel.status, to: status };

        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, 'update', 'label', labelId, JSON.stringify(changes)]
        );

        // Retornar label atualizado
        const updatedLabel = await db.get(
            `SELECT l.*, u.username as created_by_username FROM labels l LEFT JOIN users u ON l.created_by = u.id WHERE l.id = ?`,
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
router.post('/expire-mounted', authService.roleMiddleware(['master']), async (req, res) => {
    try {
        const oneMonthAgo = new Date();
        oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
        const cutoff = oneMonthAgo.toISOString().slice(0, 19);

        // Buscar etiquetas montadas com updated_at (ou created_at) há mais de 1 mês (incluir updated_at e created_at no SELECT!)
        const staleLabels = await db.all(
            `SELECT id, event_name, updated_at, created_at FROM labels WHERE status = ? AND deleted_at IS NULL`,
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
                'UPDATE labels SET status = ?, event_id = NULL, event_name = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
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



