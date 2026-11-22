const express = require('express');
const router = express.Router();
const authService = require('../auth');
const db = require('../database');
const crypto = require('crypto');

router.use(authService.authMiddleware.bind(authService));

function getTodayBrtStr() {
    const brt = new Date(Date.now() - 3 * 60 * 60 * 1000);
    return brt.toISOString().slice(0, 10);
}

function computeNextMonthDueDate(currentDueDateStr, anchorDueDay) {
    const [y, m, d] = String(currentDueDateStr).split('-').map(Number);
    const dayAnchor = Number(anchorDueDay) || d || 1;
    let nextM = m + 1;
    let nextY = y;
    while (nextM > 12) {
        nextM -= 12;
        nextY++;
    }
    const maxDay = new Date(nextY, nextM, 0).getDate();
    const finalDay = Math.min(Math.max(1, dayAnchor), maxDay);
    return `${nextY}-${String(nextM).padStart(2, '0')}-${String(finalDay).padStart(2, '0')}`;
}

// ==========================================
// RECORRÊNCIAS FIXAS (Notificação no Vencimento)
// ==========================================

// Listar recorrências fixas ativas (todas ou apenas vencidas/pendentes)
router.get('/recorrencias', async (req, res) => {
    try {
        const onlyDue = req.query.only_due === '1' || req.query.only_due === 'true';
        const today = getTodayBrtStr();

        let rows = [];
        try {
            rows = await db.all('SELECT * FROM extrato_recorrencias WHERE active = ?', [1]);
        } catch (e) {
            console.error('Erro ao consultar extrato_recorrencias:', e);
            rows = [];
        }

        let mapped = (Array.isArray(rows) ? rows : []).map(r => ({
            ...r,
            amount: Math.round((parseFloat(r.amount) || 0) * 100) / 100,
            due_day: Number(r.due_day) || Number(String(r.next_due_date || '').split('-')[2]) || 1,
            is_due: Boolean(r.next_due_date && String(r.next_due_date) <= today)
        }));

        if (onlyDue) {
            mapped = mapped.filter(r => r.is_due);
        }

        mapped.sort((a, b) => {
            const da = String(a.next_due_date || '');
            const dbStr = String(b.next_due_date || '');
            if (da !== dbStr) return da.localeCompare(dbStr);
            return (Number(a.id) || 0) - (Number(b.id) || 0);
        });

        res.json({ today, items: mapped });
    } catch (error) {
        console.error('Erro ao listar recorrências fixas:', error);
        res.status(500).json({ error: 'Erro interno ao listar recorrências fixas' });
    }
});

// Responder ao vencimento de uma recorrência fixa (confirmar ou negar a retirada/entrada)
router.post('/recorrencias/:id/responder', async (req, res) => {
    try {
        const { id } = req.params;
        const { decision, expected_due_date } = req.body;

        if (!['confirm', 'deny'].includes(decision)) {
            return res.status(400).json({ error: 'Decisão inválida (use confirm ou deny)' });
        }

        const existing = await db.get('SELECT * FROM extrato_recorrencias WHERE id = ?', [id]);
        if (!existing || Number(existing.active) !== 1) {
            return res.status(404).json({ error: 'Recorrência fixa não encontrada ou inativa' });
        }

        if (expected_due_date && String(existing.next_due_date) !== String(expected_due_date)) {
            return res.status(409).json({ error: 'Este vencimento já foi confirmado ou negado anteriormente.' });
        }

        const today = getTodayBrtStr();
        const respondedDueDate = String(existing.next_due_date || today).slice(0, 10);
        if (respondedDueDate > today) {
            return res.status(400).json({ error: 'Este lançamento ainda não atingiu a data de vencimento.' });
        }

        const dueDay = Number(existing.due_day) || Number(respondedDueDate.split('-')[2]) || 1;
        const nextDueDate = computeNextMonthDueDate(respondedDueDate, dueDay);
        const nowIso = new Date().toISOString();
        const username = req.user.username;
        const amountVal = Math.round((parseFloat(existing.amount) || 0) * 100) / 100;

        let createdTxId = null;
        if (decision === 'confirm') {
            const ins = await db.run(
                'INSERT INTO extrato_financeiro (type, amount, description, date, recurrence_group, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                [
                    existing.type || 'saida',
                    amountVal,
                    existing.description,
                    respondedDueDate,
                    `fixa_${existing.id}`,
                    username,
                    nowIso
                ]
            );
            createdTxId = ins.id;
        }

        await db.run(
            'UPDATE extrato_recorrencias SET next_due_date = ?, last_decision = ?, last_decision_date = ?, last_decision_by = ?, updated_at = ? WHERE id = ?',
            [nextDueDate, decision === 'confirm' ? 'confirmado' : 'negado', respondedDueDate, username, nowIso, id]
        );

        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [
                req.user.id,
                decision === 'confirm' ? 'confirm' : 'deny',
                'extrato_recorrencia',
                id,
                JSON.stringify({
                    description: existing.description,
                    type: existing.type,
                    amount: amountVal,
                    due_date: respondedDueDate,
                    next_due_date: nextDueDate,
                    transaction_id: createdTxId
                })
            ]
        );

        res.json({
            success: true,
            decision,
            responded_due_date: respondedDueDate,
            next_due_date: nextDueDate,
            transaction_id: createdTxId,
            still_due: nextDueDate <= today
        });
    } catch (error) {
        console.error('Erro ao responder recorrência fixa:', error);
        res.status(500).json({ error: 'Erro interno ao processar resposta da recorrência' });
    }
});

// Editar uma recorrência fixa cadastrada
router.put('/recorrencias/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { type, amount, description, next_due_date } = req.body;
        const parsedAmount = Math.round((parseFloat(amount) || 0) * 100) / 100;

        if (!type || !['entrada', 'saida'].includes(type)) {
            return res.status(400).json({ error: 'Tipo inválido (deve ser entrada ou saida)' });
        }
        if (!next_due_date || typeof next_due_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(next_due_date.trim())) {
            return res.status(400).json({ error: 'Data de próximo vencimento inválida (YYYY-MM-DD)' });
        }
        if (!description || typeof description !== 'string' || !description.trim()) {
            return res.status(400).json({ error: 'Descrição é obrigatória' });
        }
        if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
            return res.status(400).json({ error: 'Valor deve ser maior que zero' });
        }

        const existing = await db.get('SELECT * FROM extrato_recorrencias WHERE id = ?', [id]);
        if (!existing) {
            return res.status(404).json({ error: 'Recorrência fixa não encontrada' });
        }

        const cleanDate = next_due_date.trim();
        const dueDay = Number(cleanDate.split('-')[2]) || existing.due_day || 1;
        const updated_at = new Date().toISOString();

        await db.run(
            'UPDATE extrato_recorrencias SET type = ?, amount = ?, description = ?, due_day = ?, next_due_date = ?, updated_by = ?, updated_at = ? WHERE id = ?',
            [type, parsedAmount, description.trim(), dueDay, cleanDate, req.user.username, updated_at, id]
        );

        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [
                req.user.id,
                'update',
                'extrato_recorrencia',
                id,
                JSON.stringify({
                    before: { type: existing.type, amount: existing.amount, description: existing.description, next_due_date: existing.next_due_date },
                    after: { type, amount: parsedAmount, description: description.trim(), next_due_date: cleanDate, due_day: dueDay }
                })
            ]
        );

        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao atualizar recorrência fixa:', error);
        res.status(500).json({ error: 'Erro interno ao atualizar recorrência fixa' });
    }
});

// Excluir / encerrar uma recorrência fixa
router.delete('/recorrencias/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const existing = await db.get('SELECT * FROM extrato_recorrencias WHERE id = ?', [id]);
        if (!existing) {
            return res.status(404).json({ error: 'Recorrência fixa não encontrada' });
        }

        await db.run('DELETE FROM extrato_recorrencias WHERE id = ?', [id]);

        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [
                req.user.id,
                'delete',
                'extrato_recorrencia',
                id,
                JSON.stringify({ type: existing.type, amount: existing.amount, description: existing.description, next_due_date: existing.next_due_date })
            ]
        );

        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao excluir recorrência fixa:', error);
        res.status(500).json({ error: 'Erro interno ao excluir recorrência fixa' });
    }
});

// ==========================================
// LANÇAMENTOS DO EXTRATO FINANCEIRO
// ==========================================

// Listar extrato (com filtro de data opcional)
router.get('/', async (req, res) => {
    try {
        const { start_date, end_date } = req.query;
        let query = 'SELECT * FROM extrato_financeiro';
        const params = [];
        const conditions = [];

        if (start_date) {
            conditions.push('date >= ?');
            params.push(String(start_date).slice(0, 10));
        }
        if (end_date) {
            conditions.push('date <= ?');
            params.push(String(end_date).slice(0, 10));
        }

        if (conditions.length > 0) {
            query += ' WHERE ' + conditions.join(' AND ');
        }
        query += ' ORDER BY date DESC';

        let results = [];
        try {
            results = await db.all(query, params);
        } catch (e) {
            console.error('Erro na query de extrato:', e);
            results = [];
        }

        // Ordenar por data DESC e desempate por created_at DESC
        if (Array.isArray(results)) {
            results.sort((a, b) => {
                const da = String(a.date || '');
                const dbStr = String(b.date || '');
                if (da !== dbStr) return dbStr.localeCompare(da);
                return String(b.created_at || '').localeCompare(String(a.created_at || ''));
            });
        }

        res.json(results || []);
    } catch (error) {
        console.error('Erro ao listar extrato:', error);
        res.status(500).json({ error: 'Erro interno' });
    }
});

// Adicionar transação (única, parcelada mensal ou recorrência fixa)
router.post('/', async (req, res) => {
    try {
        const { type, amount, description, date, recurrence, installments } = req.body;
        const parsedAmount = Math.round((parseFloat(amount) || 0) * 100) / 100;
        if (!type || !['entrada', 'saida'].includes(type)) {
            return res.status(400).json({ error: 'Tipo inválido (deve ser entrada ou saida)' });
        }
        if (!date || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
            return res.status(400).json({ error: 'Data inválida (formato esperado: YYYY-MM-DD)' });
        }
        if (!description || typeof description !== 'string' || !description.trim()) {
            return res.status(400).json({ error: 'Descrição é obrigatória' });
        }
        if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
            return res.status(400).json({ error: 'Valor deve ser maior que zero' });
        }

        const username = req.user.username;
        const created_at = new Date().toISOString();
        const cleanDate = date.trim();

        // Caso 1: Recorrência Fixa (notifica no vencimento até confirmar ou negar)
        if (recurrence === 'fixa') {
            const dueDay = Number(cleanDate.split('-')[2]) || 1;
            const ins = await db.run(
                'INSERT INTO extrato_recorrencias (type, amount, description, due_day, next_due_date, active, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [type, parsedAmount, description.trim(), dueDay, cleanDate, 1, username, created_at]
            );

            await db.run(
                'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                [
                    req.user.id,
                    'create',
                    'extrato_recorrencia',
                    ins.id,
                    JSON.stringify({ type, amount: parsedAmount, description: description.trim(), due_day: dueDay, next_due_date: cleanDate })
                ]
            );

            const today = getTodayBrtStr();
            return res.json({
                success: true,
                is_fixed_recurrence: true,
                recurrence_id: ins.id,
                is_due_now: cleanDate <= today
            });
        }

        // Caso 2: Lançamento Único ou Parcelado por N meses
        let numInstallments = 1;
        if (recurrence === 'mensal' && installments && parseInt(installments, 10) > 1) {
            numInstallments = Math.min(parseInt(installments, 10), 60);
        }

        const groupId = numInstallments > 1 ? crypto.randomUUID() : null;
        const ids = [];
        const [y, m, d] = cleanDate.split('-').map(Number);

        for (let i = 0; i < numInstallments; i++) {
            let currentDesc = description.trim();
            if (numInstallments > 1) {
                currentDesc = `${description.trim()} (${i + 1}/${numInstallments})`;
            }

            let currentM = m + i;
            let currentY = y;
            while (currentM > 12) {
                currentM -= 12;
                currentY++;
            }

            const daysInMonth = new Date(currentY, currentM, 0).getDate();
            const currentD = d > daysInMonth ? daysInMonth : d;

            const strM = String(currentM).padStart(2, '0');
            const strD = String(currentD).padStart(2, '0');
            const dateStr = `${currentY}-${strM}-${strD}`;

            const ins = await db.run(
                'INSERT INTO extrato_financeiro (type, amount, description, date, recurrence_group, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                [type, parsedAmount, currentDesc, dateStr, groupId, username, created_at]
            );
            ids.push(ins.id);
        }

        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [
                req.user.id,
                'create',
                'extrato',
                ids[0],
                JSON.stringify({ type, amount: parsedAmount, description: description.trim(), date: cleanDate, installments: numInstallments })
            ]
        );

        res.json({ success: true, ids });
    } catch (error) {
        console.error('Erro ao adicionar transação:', error);
        res.status(500).json({ error: 'Erro interno' });
    }
});

// Editar transação existente
router.put('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { type, amount, description, date } = req.body;
        const parsedAmount = Math.round((parseFloat(amount) || 0) * 100) / 100;

        if (!type || !['entrada', 'saida'].includes(type)) {
            return res.status(400).json({ error: 'Tipo inválido (deve ser entrada ou saida)' });
        }
        if (!date || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
            return res.status(400).json({ error: 'Data inválida (formato esperado: YYYY-MM-DD)' });
        }
        if (!description || typeof description !== 'string' || !description.trim()) {
            return res.status(400).json({ error: 'Descrição é obrigatória' });
        }
        if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
            return res.status(400).json({ error: 'Valor deve ser maior que zero' });
        }

        const existing = await db.get('SELECT * FROM extrato_financeiro WHERE id = ?', [id]);
        if (!existing) {
            return res.status(404).json({ error: 'Lançamento não encontrado' });
        }

        const updated_at = new Date().toISOString();
        await db.run(
            'UPDATE extrato_financeiro SET type = ?, amount = ?, description = ?, date = ?, updated_by = ?, updated_at = ? WHERE id = ?',
            [type, parsedAmount, description.trim(), date.trim(), req.user.username, updated_at, id]
        );

        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [
                req.user.id,
                'update',
                'extrato',
                id,
                JSON.stringify({
                    before: { type: existing.type, amount: existing.amount, description: existing.description, date: existing.date },
                    after: { type, amount: parsedAmount, description: description.trim(), date: date.trim() }
                })
            ]
        );

        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao editar transação:', error);
        res.status(500).json({ error: 'Erro interno' });
    }
});

// Excluir transação
router.delete('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const existing = await db.get('SELECT * FROM extrato_financeiro WHERE id = ?', [id]);
        if (!existing) {
            return res.status(404).json({ error: 'Lançamento não encontrado' });
        }

        await db.run('DELETE FROM extrato_financeiro WHERE id = ?', [id]);

        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [
                req.user.id,
                'delete',
                'extrato',
                id,
                JSON.stringify({ type: existing.type, amount: existing.amount, description: existing.description, date: existing.date })
            ]
        );

        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao excluir transação:', error);
        res.status(500).json({ error: 'Erro interno' });
    }
});

module.exports = router;
