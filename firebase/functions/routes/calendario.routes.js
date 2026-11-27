const express = require('express');
const router = express.Router();
const authService = require('../auth');
const dbInstance = require('../database');

// Rota de debug (SEM AUTENTICAÇÃO, REMOVER DEPOIS)
// Proteção: este endpoint apaga TODA a coleção — exige login e role master
router.get('/clear-calendar', authService.authMiddleware.bind(authService), authService.roleMiddleware(['master']), async (req, res) => {
    try {
        const db = dbInstance.db;
        const snapshot = await db.collection('calendar_provisions').get();
        const batch = db.batch();
        snapshot.forEach(doc => batch.delete(doc.ref));
        await batch.commit();
        res.json({ message: 'Calendário limpo', count: snapshot.size });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Todas as rotas requerem autenticação
router.use(authService.authMiddleware.bind(authService));

// Mapa de valores por tipo (espelha dashboard.getLabelValue)
const TYPE_VALUES = {
    '2': 200,
    '5': 300,
    '10': 300,
    'bloco': 250,
    'moedas': 50,
    'moedas_miudas': 10
};

function calcTotalValue(items) {
    if (!items || !Array.isArray(items)) return 0;
    return items.reduce((sum, item) => {
        const unitValue = TYPE_VALUES[String(item.type).toLowerCase()] || 0;
        return sum + (unitValue * (item.qty || 0));
    }, 0);
}

function getTodayBrtStr() {
    const brt = new Date(Date.now() - 3 * 60 * 60 * 1000);
    return brt.toISOString().slice(0, 10);
}

// GET /api/calendario - Listar provisões com filtros
router.get('/', async (req, res) => {
    try {
        const db = dbInstance.db;
        let query = db.collection('calendar_provisions').orderBy('date', 'asc');

        // Filtro por status
        if (req.query.status && req.query.status !== 'todos') {
            query = query.where('status', '==', req.query.status);
        }

        // Filtro por data direto no Firestore (evita scan completo)
        if (req.query.month && req.query.year) {
            const m = parseInt(req.query.month);
            const y = parseInt(req.query.year);
            // Pegar mês anterior e próximo para capturar withdrawal_dates que caem no mês visualizado
            const prevY = m === 1 ? y - 1 : y;
            const prevM = m === 1 ? 12 : m - 1;
            const nextY = m === 12 ? y + 1 : y;
            const nextM = m === 12 ? 1 : m + 1;
            const startDate = `${prevY}-${String(prevM).padStart(2, '0')}-01`;
            const lastDay = new Date(nextY, nextM, 0).getDate();
            const endDate = `${nextY}-${String(nextM).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
            query = query.where('date', '>=', startDate).where('date', '<=', endDate);
        } else if (req.query.start_date && req.query.end_date) {
            query = query.where('date', '>=', req.query.start_date).where('date', '<=', req.query.end_date);
        }

        const snapshot = await query.get();
        let results = [];
        snapshot.forEach(doc => {
            const data = doc.data();
            // Parse items se for string JSON
            let items = data.items;
            if (typeof items === 'string') {
                try { items = JSON.parse(items); } catch(e) { items = []; }
            }
            results.push({
                id: doc.id,
                ...data,
                items: items || []
            });
        });

        // Filtro refinado por mês/ano em memória (para o mês exato após range expandido)
        if (req.query.month && req.query.year) {
            const m = parseInt(req.query.month);
            const y = parseInt(req.query.year);
            results = results.filter(r => {
                const d = new Date(r.date + 'T00:00:00');
                const matchDate = d.getMonth() + 1 === m && d.getFullYear() === y;
                // Também incluir se withdrawal_date cai nesse mês
                if (r.withdrawal_date) {
                    const wd = new Date(r.withdrawal_date + 'T00:00:00');
                    const matchWithdrawal = wd.getMonth() + 1 === m && wd.getFullYear() === y;
                    return matchDate || matchWithdrawal;
                }
                return matchDate;
            });
        }

        // Por padrão, solicitações encerradas como "nao_realizado" não entram em consultas de alertas/resumos
        // (apenas na tela completa do Calendário via include_all=1 ou filtro explícito status=nao_realizado)
        const includeAll = req.query.include_all === '1'
            || req.query.include_all === 'true'
            || req.query.status === 'nao_realizado';
        if (!includeAll) {
            results = results.filter(r => {
                const st = String(r.status || '').trim().toLowerCase();
                return st !== 'nao_realizado' && st !== 'não_realizado' && !r.not_withdrawn_at;
            });
        }

        res.json(results);
    } catch (error) {
        console.error('Erro ao buscar provisões:', error);
        res.status(500).json({ error: 'Erro ao buscar provisões do calendário' });
    }
});

// POST /api/calendario - Criar nova provisão
router.post('/', async (req, res) => {
    try {
        const db = dbInstance.db;
        const { date, withdrawal_date, description, items, notes } = req.body;

        if (!date) {
            return res.status(400).json({ error: 'A data é obrigatória' });
        }

        const parsedItems = typeof items === 'string' ? JSON.parse(items) : (items || []);
        const totalValue = calcTotalValue(parsedItems);

        const provisionData = {
            date,
            withdrawal_date: withdrawal_date || '',
            description: (description || '').trim(),
            items: parsedItems,
            total_value: totalValue,
            status: 'pendente',
            source: 'manual',
            notes: (notes || '').trim(),
            created_by: req.user.id,
            created_by_username: req.user.username,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        };

        const docRef = await db.collection('calendar_provisions').add(provisionData);
        res.status(201).json({ id: docRef.id, ...provisionData });
    } catch (error) {
        console.error('Erro ao criar provisão:', error);
        res.status(500).json({ error: 'Erro ao criar provisão' });
    }
});

// PUT /api/calendario/:id - Atualizar provisão
router.put('/:id', async (req, res) => {
    try {
        const db = dbInstance.db;
        const { id } = req.params;
        const { date, withdrawal_date, description, items, notes } = req.body;

        const docRef = db.collection('calendar_provisions').doc(id);
        const doc = await docRef.get();
        if (!doc.exists) {
            return res.status(404).json({ error: 'Provisão não encontrada' });
        }

        const currentData = doc.data();
        const parsedItems = items !== undefined
            ? (typeof items === 'string' ? JSON.parse(items) : (items || []))
            : (typeof currentData.items === 'string' ? JSON.parse(currentData.items) : (currentData.items || []));
        const totalValue = calcTotalValue(parsedItems);

        const updateData = {
            date: date || currentData.date,
            withdrawal_date: withdrawal_date !== undefined ? withdrawal_date : (currentData.withdrawal_date || ''),
            description: description !== undefined ? String(description || '').trim() : (currentData.description || ''),
            items: parsedItems,
            total_value: totalValue,
            notes: notes !== undefined ? String(notes || '').trim() : (currentData.notes || ''),
            updated_at: new Date().toISOString()
        };

        await docRef.update(updateData);
        res.json({ id, ...doc.data(), ...updateData });
    } catch (error) {
        console.error('Erro ao atualizar provisão:', error);
        res.status(500).json({ error: 'Erro ao atualizar provisão' });
    }
});

// PUT /api/calendario/:id/status - Atualizar status (ao confirmar saque, lança Entrada "Saque Troco" no Extrato Financeiro)
router.put('/:id/status', async (req, res) => {
    try {
        const db = dbInstance.db;
        const { id } = req.params;
        const {
            status,
            withdrawal_confirmed,
            matches_provisioned,
            withdrawn_amount,
            withdrawal_date
        } = req.body;

        const validStatuses = ['pendente', 'provisionado', 'sacado', 'nao_realizado'];
        if (!validStatuses.includes(status)) {
            return res.status(400).json({ error: 'Status inválido. Use: pendente, provisionado, sacado ou nao_realizado' });
        }

        const docRef = db.collection('calendar_provisions').doc(id);
        const doc = await docRef.get();
        if (!doc.exists) {
            return res.status(404).json({ error: 'Provisão não encontrada' });
        }

        const currentData = doc.data();
        const nowIso = new Date().toISOString();
        const username = (req.user && req.user.username) || 'sistema';

        const updateData = {
            status,
            updated_at: nowIso
        };

        let extratoTxId = currentData.extrato_tx_id || null;
        let removedExtratoTxId = null;

        if (status === 'provisionado') {
            updateData.provisioned_at = nowIso;
        } else if (status === 'nao_realizado') {
            updateData.not_withdrawn_at = nowIso;
            updateData.not_withdrawn_by = username;
        }

        if (currentData.status === 'nao_realizado' && status !== 'nao_realizado') {
            updateData.not_withdrawn_at = null;
            updateData.not_withdrawn_by = null;
        }

        // Se estava "sacado" e voltou para outro status, ou se foi encerrado como "nao_realizado", remover eventual entrada vinculada no Extrato Financeiro
        if ((currentData.status === 'sacado' && status !== 'sacado') || status === 'nao_realizado') {
            let linkedRows = [];
            try {
                linkedRows = await dbInstance.all('SELECT * FROM extrato_financeiro WHERE provision_id = ?', [id]);
            } catch (e) {
                linkedRows = [];
            }
            if ((!linkedRows || linkedRows.length === 0) && currentData.extrato_tx_id != null) {
                const byId = await dbInstance.get('SELECT * FROM extrato_financeiro WHERE id = ?', [currentData.extrato_tx_id]).catch(() => null);
                if (byId) linkedRows = [byId];
            }
            for (const row of (linkedRows || [])) {
                await dbInstance.run('DELETE FROM extrato_financeiro WHERE id = ?', [row.id]);
                removedExtratoTxId = row.id;
            }
            updateData.withdrawn_at = null;
            updateData.withdrawn_by = null;
            updateData.withdrawn_value = null;
            updateData.value_matched_provision = null;
            updateData.extrato_tx_id = null;
            extratoTxId = null;
        }

        if (status === 'sacado') {
            if (withdrawal_confirmed === false) {
                return res.status(400).json({ error: 'Confirmação de saque recusada pelo usuário.' });
            }

            let parsedItems = currentData.items;
            if (typeof parsedItems === 'string') {
                try { parsedItems = JSON.parse(parsedItems); } catch (e) { parsedItems = []; }
            }
            const provisionedValue = Math.round(((typeof currentData.total_value === 'number' && currentData.total_value > 0)
                ? currentData.total_value
                : calcTotalValue(parsedItems)) * 100) / 100;

            let finalAmount = NaN;
            if (withdrawn_amount !== undefined && withdrawn_amount !== null && String(withdrawn_amount).trim() !== '') {
                finalAmount = Math.round((parseFloat(withdrawn_amount) || 0) * 100) / 100;
            } else if (matches_provisioned && provisionedValue > 0) {
                finalAmount = provisionedValue;
            }

            if (!Number.isFinite(finalAmount) || finalAmount <= 0) {
                return res.status(400).json({
                    error: 'Informe um valor sacado maior que zero para lançar a entrada de Saque Troco no Extrato Financeiro.'
                });
            }

            const candidateDate = (typeof withdrawal_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(withdrawal_date.trim()))
                ? withdrawal_date.trim()
                : ((typeof currentData.withdrawal_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(currentData.withdrawal_date.trim()))
                    ? currentData.withdrawal_date.trim()
                    : getTodayBrtStr());

            const provDesc = String(currentData.description || '').trim();
            const txDescription = provDesc ? `Saque Troco - ${provDesc}` : 'Saque Troco';
            const cleanResponsible = (typeof req.body.responsible === 'string' && req.body.responsible.trim())
                ? req.body.responsible.trim()
                : username;
            const didMatch = provisionedValue > 0
                ? Math.abs(finalAmount - provisionedValue) < 0.005
                : Boolean(matches_provisioned);

            // Evitar duplicidade caso já exista lançamento vinculado a esta provisão
            let existingTx = null;
            try {
                const byProv = await dbInstance.all('SELECT * FROM extrato_financeiro WHERE provision_id = ?', [id]);
                if (Array.isArray(byProv) && byProv.length > 0) existingTx = byProv[0];
            } catch (e) {
                existingTx = null;
            }
            if (!existingTx && currentData.extrato_tx_id != null) {
                existingTx = await dbInstance.get('SELECT * FROM extrato_financeiro WHERE id = ?', [currentData.extrato_tx_id]).catch(() => null);
            }

            if (existingTx) {
                await dbInstance.run(
                    'UPDATE extrato_financeiro SET type = ?, amount = ?, description = ?, responsible = ?, date = ?, status = ?, is_bank_deposit = ?, is_saque_troco = ?, provisioned_amount = ?, value_matched_provision = ?, updated_by = ?, updated_at = ? WHERE id = ?',
                    ['entrada', finalAmount, txDescription, cleanResponsible, candidateDate, 'confirmado', 0, 1, provisionedValue, didMatch ? 1 : 0, username, nowIso, existingTx.id]
                );
                extratoTxId = existingTx.id;
            } else {
                const ins = await dbInstance.run(
                    'INSERT INTO extrato_financeiro (type, amount, description, responsible, date, status, is_bank_deposit, is_saque_troco, provision_id, provisioned_amount, value_matched_provision, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                    ['entrada', finalAmount, txDescription, cleanResponsible, candidateDate, 'confirmado', 0, 1, id, provisionedValue, didMatch ? 1 : 0, username, nowIso]
                );
                extratoTxId = ins.id;
            }

            updateData.withdrawn_at = nowIso;
            updateData.withdrawn_by = username;
            updateData.responsible = cleanResponsible;
            updateData.withdrawn_value = finalAmount;
            updateData.value_matched_provision = didMatch;
            updateData.withdrawal_date = candidateDate;
            updateData.extrato_tx_id = extratoTxId;

            if (req.user && req.user.id) {
                await dbInstance.run(
                    'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                    [
                        req.user.id,
                        'confirm_saque',
                        'calendario_provisao',
                        id,
                        JSON.stringify({
                            withdrawal_date: candidateDate,
                            provisioned_value: provisionedValue,
                            withdrawn_value: finalAmount,
                            value_matched_provision: didMatch,
                            extrato_tx_id: extratoTxId,
                            extrato_description: txDescription
                        })
                    ]
                ).catch(err => console.error('Erro ao gravar audit_log de saque troco:', err));
            }
        } else if (status === 'nao_realizado' && req.user && req.user.id) {
            await dbInstance.run(
                'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                [
                    req.user.id,
                    'saque_nao_realizado',
                    'calendario_provisao',
                    id,
                    JSON.stringify({
                        previous_status: currentData.status,
                        new_status: 'nao_realizado',
                        withdrawal_date: currentData.withdrawal_date || null,
                        removed_extrato_tx_id: removedExtratoTxId
                    })
                ]
            ).catch(err => console.error('Erro ao gravar audit_log de saque não realizado:', err));
        } else if (removedExtratoTxId != null && req.user && req.user.id) {
            await dbInstance.run(
                'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                [
                    req.user.id,
                    'revert_saque',
                    'calendario_provisao',
                    id,
                    JSON.stringify({
                        previous_status: currentData.status,
                        new_status: status,
                        removed_extrato_tx_id: removedExtratoTxId
                    })
                ]
            ).catch(err => console.error('Erro ao gravar audit_log de estorno de saque:', err));
        }

        await docRef.update(updateData);
        res.json({
            id,
            ...currentData,
            ...updateData,
            extrato_tx_id: extratoTxId,
            removed_extrato_tx_id: removedExtratoTxId
        });
    } catch (error) {
        console.error('Erro ao atualizar status:', error);
        res.status(500).json({ error: 'Erro ao atualizar status' });
    }
});

// DELETE /api/calendario/:id - Excluir provisão
router.delete('/:id', async (req, res) => {
    try {
        const db = dbInstance.db;
        const { id } = req.params;

        const docRef = db.collection('calendar_provisions').doc(id);
        const doc = await docRef.get();
        if (!doc.exists) {
            return res.status(404).json({ error: 'Provisão não encontrada' });
        }

        await docRef.delete();
        res.json({ message: 'Provisão excluída com sucesso' });
    } catch (error) {
        console.error('Erro ao excluir provisão:', error);
        res.status(500).json({ error: 'Erro ao excluir provisão' });
    }
});

// POST /api/calendario/import - Importar provisões via Excel (array de objetos)
router.post('/import', async (req, res) => {
    try {
        const db = dbInstance.db;
        const { entries } = req.body;

        if (!entries || !Array.isArray(entries) || entries.length === 0) {
            return res.status(400).json({ error: 'Nenhuma entrada para importar' });
        }

        console.log(`[Import] Iniciando importação de ${entries.length} registros`);
        // Buscar provisões existentes identificadas por data + data de saque + descrição (nome do evento)
        const existingSnapshot = await db.collection('calendar_provisions').get();
        const existingDocs = new Map();
        const makeCalendarKey = (dateVal, wDateVal, descVal) =>
            `${dateVal || ''}|${wDateVal || ''}|${String(descVal || '').trim().toUpperCase()}`;

        existingSnapshot.forEach(doc => {
            const data = doc.data();
            existingDocs.set(makeCalendarKey(data.date, data.withdrawal_date, data.description), doc.ref);
        });
        console.log(`[Import] Carregados ${existingDocs.size} registros existentes`);

        const ops = [];
        const created = [];
        let updatedCount = 0;
        let createdCount = 0;

        for (const entry of entries) {
            if (!entry.date) continue;

            const descClean = String(entry.description || '').trim();
            const key = makeCalendarKey(entry.date, entry.withdrawal_date, descClean);
            const parsedItems = typeof entry.items === 'string' ? JSON.parse(entry.items) : (entry.items || []);
            const totalValue = calcTotalValue(parsedItems);

            const provisionData = {
                description: descClean,
                items: parsedItems,
                total_value: totalValue,
                source: 'import',
                notes: (entry.notes || '').trim(),
                updated_at: new Date().toISOString()
            };

            if (existingDocs.has(key)) {
                const docRef = existingDocs.get(key);
                ops.push({ type: 'update', ref: docRef, data: provisionData });
                updatedCount++;
                created.push({ id: docRef.id, date: entry.date, withdrawal_date: entry.withdrawal_date || '', ...provisionData });
            } else {
                const docRef = db.collection('calendar_provisions').doc();
                const newData = {
                    ...provisionData,
                    date: entry.date,
                    withdrawal_date: entry.withdrawal_date || '',
                    status: 'pendente',
                    created_by: req.user ? req.user.id : 'sistema',
                    created_by_username: req.user ? req.user.username : 'Sistema Importação',
                    created_at: new Date().toISOString()
                };
                ops.push({ type: 'set', ref: docRef, data: newData });
                createdCount++;
                created.push({ id: docRef.id, ...newData });
                existingDocs.set(key, docRef);
            }
        }

        console.log(`[Import] Pronto para commit: ${createdCount} novos, ${updatedCount} atualizados`);
        for (let i = 0; i < ops.length; i += 450) {
            const batch = db.batch();
            ops.slice(i, i + 450).forEach(op => {
                if (op.type === 'set') batch.set(op.ref, op.data);
                else batch.update(op.ref, op.data);
            });
            await batch.commit();
        }
        console.log(`[Import] Batch commit finalizado com sucesso`);
        
        let message = `${createdCount} provisões importadas (novas)`;
        if (updatedCount > 0) message += ` e ${updatedCount} atualizadas`;
        res.status(201).json({ message, entries: created });
    } catch (error) {
        console.error('Erro ao importar provisões:', error);
        res.status(500).json({ error: 'Erro ao importar provisões' });
    }
});

// DELETE /api/calendario/cleanup-duplicates - Remover duplicatas reais (mesma data, data de saque e descrição)
router.delete('/cleanup-duplicates', async (req, res) => {
    try {
        const db = dbInstance.db;
        const snapshot = await db.collection('calendar_provisions').get();
        
        const docs = [];
        snapshot.forEach(doc => {
            const data = doc.data();
            docs.push({
                id: doc.id,
                date: data.date,
                withdrawal_date: data.withdrawal_date || '',
                description: String(data.description || '').trim().toUpperCase()
            });
        });

        // Agrupar por date + withdrawal_date + description
        const groups = {};
        docs.forEach(d => {
            const key = `${d.date}|${d.withdrawal_date}|${d.description}`;
            if (!groups[key]) groups[key] = [];
            groups[key].push(d);
        });

        // Deletar duplicatas
        const toDelete = [];
        Object.values(groups).forEach(group => {
            for (let i = 1; i < group.length; i++) {
                toDelete.push(group[i].id);
            }
        });

        for (let i = 0; i < toDelete.length; i += 450) {
            const batch = db.batch();
            toDelete.slice(i, i + 450).forEach(id => {
                batch.delete(db.collection('calendar_provisions').doc(id));
            });
            await batch.commit();
        }

        res.json({ 
            message: `${toDelete.length} duplicatas removidas. ${Object.keys(groups).length} lançamento(s) único(s) mantido(s).`,
            removed: toDelete.length,
            remaining: Object.keys(groups).length
        });
    } catch (error) {
        console.error('Erro ao limpar duplicatas:', error);
        res.status(500).json({ error: 'Erro ao limpar duplicatas' });
    }
});

module.exports = router;
