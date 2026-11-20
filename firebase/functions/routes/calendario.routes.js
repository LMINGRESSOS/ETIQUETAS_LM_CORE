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

// PUT /api/calendario/:id/status - Atualizar status
router.put('/:id/status', async (req, res) => {
    try {
        const db = dbInstance.db;
        const { id } = req.params;
        const { status } = req.body;

        const validStatuses = ['pendente', 'provisionado', 'sacado'];
        if (!validStatuses.includes(status)) {
            return res.status(400).json({ error: 'Status inválido. Use: pendente, provisionado ou sacado' });
        }

        const docRef = db.collection('calendar_provisions').doc(id);
        const doc = await docRef.get();
        if (!doc.exists) {
            return res.status(404).json({ error: 'Provisão não encontrada' });
        }

        const updateData = {
            status,
            updated_at: new Date().toISOString()
        };

        if (status === 'provisionado') {
            updateData.provisioned_at = new Date().toISOString();
        } else if (status === 'sacado') {
            updateData.withdrawn_at = new Date().toISOString();
        }

        await docRef.update(updateData);
        res.json({ id, ...doc.data(), ...updateData });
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
