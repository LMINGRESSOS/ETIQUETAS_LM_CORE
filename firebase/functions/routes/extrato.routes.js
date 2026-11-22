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
// RECORRÊNCIAS FIXAS E SAÍDAS PENDENTES DE CONFIRMAÇÃO
// ==========================================

// Listar recorrências fixas ativas + saídas avulsas/parceladas pendentes de confirmação
router.get('/recorrencias', async (req, res) => {
    try {
        const onlyDue = req.query.only_due === '1' || req.query.only_due === 'true';
        const today = getTodayBrtStr();

        const [fixedRows, pendingTxRows] = await Promise.all([
            db.all('SELECT * FROM extrato_recorrencias WHERE active = ?', [1]).catch(e => {
                console.error('Erro ao consultar extrato_recorrencias:', e);
                return [];
            }),
            db.all('SELECT * FROM extrato_financeiro WHERE status = ?', ['pendente']).catch(e => {
                console.error('Erro ao consultar saídas pendentes:', e);
                return [];
            })
        ]);

        let mappedFixed = (Array.isArray(fixedRows) ? fixedRows : []).map(r => ({
            ...r,
            source_kind: 'fixa',
            amount: Math.round((parseFloat(r.amount) || 0) * 100) / 100,
            due_day: Number(r.due_day) || Number(String(r.next_due_date || '').split('-')[2]) || 1,
            is_due: Boolean(r.next_due_date && String(r.next_due_date) <= today)
        }));

        let mappedPendingLaunches = (Array.isArray(pendingTxRows) ? pendingTxRows : []).map(tx => ({
            ...tx,
            source_kind: 'lancamento',
            amount: Math.round((parseFloat(tx.amount) || 0) * 100) / 100,
            next_due_date: tx.date,
            is_due: Boolean(tx.date && String(tx.date) <= today)
        }));

        if (onlyDue) {
            mappedFixed = mappedFixed.filter(r => r.is_due);
            mappedPendingLaunches = mappedPendingLaunches.filter(tx => tx.is_due);
        }

        const sortByDue = (a, b) => {
            const da = String(a.next_due_date || '');
            const dbStr = String(b.next_due_date || '');
            if (da !== dbStr) return da.localeCompare(dbStr);
            return (Number(a.id) || 0) - (Number(b.id) || 0);
        };

        mappedFixed.sort(sortByDue);
        mappedPendingLaunches.sort(sortByDue);

        res.json({
            today,
            items: mappedFixed,
            pending_launches: mappedPendingLaunches
        });
    } catch (error) {
        console.error('Erro ao listar recorrências e pendências:', error);
        res.status(500).json({ error: 'Erro interno ao listar recorrências e pendências' });
    }
});

// Responder ao vencimento de uma recorrência fixa (confirmar ou negar a retirada/entrada, com validação de valor)
router.post('/recorrencias/:id/responder', async (req, res) => {
    try {
        const { id } = req.params;
        const { decision, expected_due_date, confirmed_amount, update_base_amount } = req.body;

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
        const scheduledAmount = Math.round((parseFloat(existing.amount) || 0) * 100) / 100;

        let finalAmount = scheduledAmount;
        if (decision === 'confirm' && confirmed_amount !== undefined && confirmed_amount !== null && String(confirmed_amount).trim() !== '') {
            finalAmount = Math.round((parseFloat(confirmed_amount) || 0) * 100) / 100;
            if (!Number.isFinite(finalAmount) || finalAmount <= 0) {
                return res.status(400).json({ error: 'O valor confirmado deve ser maior que zero.' });
            }
        }

        const didMatch = Math.abs(finalAmount - scheduledAmount) < 0.005 ? 1 : 0;
        const shouldUpdateBase = Boolean(decision === 'confirm' && update_base_amount && !didMatch);

        let createdTxId = null;
        if (decision === 'confirm') {
            const respPerson = (typeof req.body.responsible === 'string' && req.body.responsible.trim())
                ? req.body.responsible.trim()
                : (existing.responsible || username);
            const ins = await db.run(
                'INSERT INTO extrato_financeiro (type, amount, scheduled_amount, value_matched_scheduled, description, responsible, date, status, is_bank_deposit, is_saque_troco, recurrence_group, created_by, responded_by, responded_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [
                    existing.type || 'saida',
                    finalAmount,
                    scheduledAmount,
                    didMatch,
                    existing.description,
                    respPerson,
                    respondedDueDate,
                    'confirmado',
                    Number(existing.is_bank_deposit) ? 1 : 0,
                    Number(existing.is_saque_troco) ? 1 : 0,
                    `fixa_${existing.id}`,
                    username,
                    username,
                    nowIso,
                    nowIso
                ]
            );
            createdTxId = ins.id;
        }

        if (shouldUpdateBase) {
            await db.run(
                'UPDATE extrato_recorrencias SET amount = ?, next_due_date = ?, last_decision = ?, last_decision_date = ?, last_decision_by = ?, updated_by = ?, updated_at = ? WHERE id = ?',
                [finalAmount, nextDueDate, 'confirmado', respondedDueDate, username, username, nowIso, id]
            );
        } else {
            await db.run(
                'UPDATE extrato_recorrencias SET next_due_date = ?, last_decision = ?, last_decision_date = ?, last_decision_by = ?, updated_at = ? WHERE id = ?',
                [nextDueDate, decision === 'confirm' ? 'confirmado' : 'negado', respondedDueDate, username, nowIso, id]
            );
        }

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
                    scheduled_amount: scheduledAmount,
                    confirmed_amount: decision === 'confirm' ? finalAmount : null,
                    value_matched_scheduled: decision === 'confirm' ? Boolean(didMatch) : null,
                    updated_base_amount: shouldUpdateBase,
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
            confirmed_amount: decision === 'confirm' ? finalAmount : null,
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
        const { type, amount, description, responsible, next_due_date, is_bank_deposit, is_saque_troco } = req.body;
        const parsedAmount = Math.round((parseFloat(amount) || 0) * 100) / 100;
        const bankDepositFlag = (type === 'saida' && is_bank_deposit) ? 1 : 0;
        const saqueTrocoFlag = (type === 'entrada' && is_saque_troco) ? 1 : 0;
        const finalDesc = (typeof description === 'string' && description.trim())
            ? description.trim()
            : (bankDepositFlag ? 'Depósito Bancário' : (saqueTrocoFlag ? 'Saque Troco' : ''));
        const cleanResponsible = typeof responsible === 'string' ? responsible.trim() : '';

        if (!type || !['entrada', 'saida'].includes(type)) {
            return res.status(400).json({ error: 'Tipo inválido (deve ser entrada ou saida)' });
        }
        if (!next_due_date || typeof next_due_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(next_due_date.trim())) {
            return res.status(400).json({ error: 'Data de próximo vencimento inválida (YYYY-MM-DD)' });
        }
        if (!finalDesc) {
            return res.status(400).json({ error: 'Descrição é obrigatória' });
        }
        if (!cleanResponsible) {
            return res.status(400).json({ error: 'O campo Responsável é obrigatório' });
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
            'UPDATE extrato_recorrencias SET type = ?, amount = ?, description = ?, responsible = ?, is_bank_deposit = ?, is_saque_troco = ?, due_day = ?, next_due_date = ?, updated_by = ?, updated_at = ? WHERE id = ?',
            [type, parsedAmount, finalDesc, cleanResponsible, bankDepositFlag, saqueTrocoFlag, dueDay, cleanDate, req.user.username, updated_at, id]
        );

        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [
                req.user.id,
                'update',
                'extrato_recorrencia',
                id,
                JSON.stringify({
                    before: { type: existing.type, amount: existing.amount, description: existing.description, responsible: existing.responsible, next_due_date: existing.next_due_date, is_bank_deposit: existing.is_bank_deposit, is_saque_troco: existing.is_saque_troco },
                    after: { type, amount: parsedAmount, description: finalDesc, responsible: cleanResponsible, next_due_date: cleanDate, due_day: dueDay, is_bank_deposit: bankDepositFlag, is_saque_troco: saqueTrocoFlag }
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

// Responder (confirmar ou negar retirada, com validação de valor) em saída avulsa ou parcelada pendente
router.post('/:id/responder', async (req, res) => {
    try {
        const { id } = req.params;
        const { decision, confirmed_amount } = req.body;

        if (!['confirm', 'deny'].includes(decision)) {
            return res.status(400).json({ error: 'Decisão inválida (use confirm ou deny)' });
        }

        const existing = await db.get('SELECT * FROM extrato_financeiro WHERE id = ?', [id]);
        if (!existing) {
            return res.status(404).json({ error: 'Lançamento não encontrado' });
        }

        if (existing.status && existing.status !== 'pendente') {
            return res.status(409).json({ error: 'Esta saída já foi confirmada ou negada anteriormente.' });
        }

        const scheduledAmount = Math.round((parseFloat(existing.amount) || 0) * 100) / 100;
        let finalAmount = scheduledAmount;
        if (decision === 'confirm' && confirmed_amount !== undefined && confirmed_amount !== null && String(confirmed_amount).trim() !== '') {
            finalAmount = Math.round((parseFloat(confirmed_amount) || 0) * 100) / 100;
            if (!Number.isFinite(finalAmount) || finalAmount <= 0) {
                return res.status(400).json({ error: 'O valor confirmado deve ser maior que zero.' });
            }
        }

        const didMatch = Math.abs(finalAmount - scheduledAmount) < 0.005 ? 1 : 0;
        const newStatus = decision === 'confirm' ? 'confirmado' : 'negado';
        const nowIso = new Date().toISOString();
        const username = req.user.username;

        if (decision === 'confirm') {
            await db.run(
                'UPDATE extrato_financeiro SET amount = ?, scheduled_amount = ?, value_matched_scheduled = ?, status = ?, responded_by = ?, responded_at = ?, updated_at = ? WHERE id = ?',
                [finalAmount, scheduledAmount, didMatch, newStatus, username, nowIso, nowIso, id]
            );
        } else {
            await db.run(
                'UPDATE extrato_financeiro SET status = ?, responded_by = ?, responded_at = ?, updated_at = ? WHERE id = ?',
                [newStatus, username, nowIso, nowIso, id]
            );
        }

        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [
                req.user.id,
                decision === 'confirm' ? 'confirm' : 'deny',
                'extrato',
                id,
                JSON.stringify({
                    description: existing.description,
                    type: existing.type,
                    scheduled_amount: scheduledAmount,
                    confirmed_amount: decision === 'confirm' ? finalAmount : null,
                    value_matched_scheduled: decision === 'confirm' ? Boolean(didMatch) : null,
                    date: existing.date,
                    status: newStatus
                })
            ]
        );

        res.json({
            success: true,
            decision,
            status: newStatus,
            id,
            confirmed_amount: decision === 'confirm' ? finalAmount : null
        });
    } catch (error) {
        console.error('Erro ao responder saída pendente:', error);
        res.status(500).json({ error: 'Erro interno ao processar confirmação da saída' });
    }
});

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

        // Ocultar saídas negadas (não ocorreram) e ordenar por data DESC / created_at DESC
        if (Array.isArray(results)) {
            results = results.filter(r => r.status !== 'negado');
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
        const { type, amount, description, responsible, date, recurrence, installments, is_bank_deposit, is_saque_troco } = req.body;
        const parsedAmount = Math.round((parseFloat(amount) || 0) * 100) / 100;
        const bankDepositFlag = (type === 'saida' && is_bank_deposit) ? 1 : 0;
        const saqueTrocoFlag = (type === 'entrada' && is_saque_troco) ? 1 : 0;
        const finalDesc = (typeof description === 'string' && description.trim())
            ? description.trim()
            : (bankDepositFlag ? 'Depósito Bancário' : (saqueTrocoFlag ? 'Saque Troco' : ''));
        const cleanResponsible = typeof responsible === 'string' ? responsible.trim() : '';

        if (!type || !['entrada', 'saida'].includes(type)) {
            return res.status(400).json({ error: 'Tipo inválido (deve ser entrada ou saida)' });
        }
        if (!date || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
            return res.status(400).json({ error: 'Data inválida (formato esperado: YYYY-MM-DD)' });
        }
        if (!finalDesc) {
            return res.status(400).json({ error: 'Descrição é obrigatória' });
        }
        if (!cleanResponsible) {
            return res.status(400).json({ error: 'O campo Responsável é obrigatório' });
        }
        if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
            return res.status(400).json({ error: 'Valor deve ser maior que zero' });
        }

        const username = req.user.username;
        const created_at = new Date().toISOString();
        const cleanDate = date.trim();
        const today = getTodayBrtStr();

        // Caso 1: Recorrência Fixa (notifica no vencimento todo mês até confirmar ou negar)
        if (recurrence === 'fixa') {
            const dueDay = Number(cleanDate.split('-')[2]) || 1;
            const ins = await db.run(
                'INSERT INTO extrato_recorrencias (type, amount, description, responsible, is_bank_deposit, is_saque_troco, due_day, next_due_date, active, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [type, parsedAmount, finalDesc, cleanResponsible, bankDepositFlag, saqueTrocoFlag, dueDay, cleanDate, 1, username, created_at]
            );

            await db.run(
                'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                [
                    req.user.id,
                    'create',
                    'extrato_recorrencia',
                    ins.id,
                    JSON.stringify({ type, amount: parsedAmount, description: finalDesc, responsible: cleanResponsible, is_bank_deposit: bankDepositFlag, is_saque_troco: saqueTrocoFlag, due_day: dueDay, next_due_date: cleanDate })
                ]
            );

            return res.json({
                success: true,
                is_fixed_recurrence: true,
                recurrence_id: ins.id,
                is_due_now: cleanDate <= today
            });
        }

        // Caso 2: Lançamento Único ou Parcelado por N meses
        // Regra de negócio: TODAS as saídas (recorrentes fixas ou não) aguardam confirmação na data da saída
        const initialStatus = type === 'saida' ? 'pendente' : 'confirmado';

        let numInstallments = 1;
        if (recurrence === 'mensal' && installments && parseInt(installments, 10) > 1) {
            numInstallments = Math.min(parseInt(installments, 10), 60);
        }

        const groupId = numInstallments > 1 ? crypto.randomUUID() : null;
        const ids = [];
        const insertedDates = [];
        const [y, m, d] = cleanDate.split('-').map(Number);

        for (let i = 0; i < numInstallments; i++) {
            let currentDesc = finalDesc;
            if (numInstallments > 1) {
                currentDesc = `${finalDesc} (${i + 1}/${numInstallments})`;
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
            insertedDates.push(dateStr);

            const ins = await db.run(
                'INSERT INTO extrato_financeiro (type, amount, description, responsible, date, status, is_bank_deposit, is_saque_troco, recurrence_group, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [type, parsedAmount, currentDesc, cleanResponsible, dateStr, initialStatus, bankDepositFlag, saqueTrocoFlag, groupId, username, created_at]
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
                JSON.stringify({ type, amount: parsedAmount, description: finalDesc, responsible: cleanResponsible, is_bank_deposit: bankDepositFlag, is_saque_troco: saqueTrocoFlag, date: cleanDate, installments: numInstallments, status: initialStatus })
            ]
        );

        const anyDueNow = initialStatus === 'pendente' && insertedDates.some(dt => dt <= today);

        res.json({
            success: true,
            ids,
            status: initialStatus,
            is_due_now: anyDueNow
        });
    } catch (error) {
        console.error('Erro ao adicionar transação:', error);
        res.status(500).json({ error: 'Erro interno' });
    }
});

// Editar transação existente
router.put('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { type, amount, description, responsible, date, is_bank_deposit, is_saque_troco } = req.body;
        const parsedAmount = Math.round((parseFloat(amount) || 0) * 100) / 100;
        const bankDepositFlag = (type === 'saida' && is_bank_deposit) ? 1 : 0;
        const saqueTrocoFlag = (type === 'entrada' && is_saque_troco) ? 1 : 0;
        const finalDesc = (typeof description === 'string' && description.trim())
            ? description.trim()
            : (bankDepositFlag ? 'Depósito Bancário' : (saqueTrocoFlag ? 'Saque Troco' : ''));
        const cleanResponsible = typeof responsible === 'string' ? responsible.trim() : '';

        if (!type || !['entrada', 'saida'].includes(type)) {
            return res.status(400).json({ error: 'Tipo inválido (deve ser entrada ou saida)' });
        }
        if (!date || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
            return res.status(400).json({ error: 'Data inválida (formato esperado: YYYY-MM-DD)' });
        }
        if (!finalDesc) {
            return res.status(400).json({ error: 'Descrição é obrigatória' });
        }
        if (!cleanResponsible) {
            return res.status(400).json({ error: 'O campo Responsável é obrigatório' });
        }
        if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
            return res.status(400).json({ error: 'Valor deve ser maior que zero' });
        }

        const existing = await db.get('SELECT * FROM extrato_financeiro WHERE id = ?', [id]);
        if (!existing) {
            return res.status(404).json({ error: 'Lançamento não encontrado' });
        }

        const cleanDate = date.trim();
        const updated_at = new Date().toISOString();
        let nextStatus = existing.status || 'confirmado';
        if (type === 'entrada' && nextStatus === 'pendente') {
            nextStatus = 'confirmado';
        }

        await db.run(
            'UPDATE extrato_financeiro SET type = ?, amount = ?, description = ?, responsible = ?, is_bank_deposit = ?, is_saque_troco = ?, date = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?',
            [type, parsedAmount, finalDesc, cleanResponsible, bankDepositFlag, saqueTrocoFlag, cleanDate, nextStatus, req.user.username, updated_at, id]
        );

        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [
                req.user.id,
                'update',
                'extrato',
                id,
                JSON.stringify({
                    before: { type: existing.type, amount: existing.amount, description: existing.description, responsible: existing.responsible, is_bank_deposit: existing.is_bank_deposit, is_saque_troco: existing.is_saque_troco, date: existing.date, status: existing.status },
                    after: { type, amount: parsedAmount, description: finalDesc, responsible: cleanResponsible, is_bank_deposit: bankDepositFlag, is_saque_troco: saqueTrocoFlag, date: cleanDate, status: nextStatus }
                })
            ]
        );

        const today = getTodayBrtStr();
        res.json({
            success: true,
            is_due_now: nextStatus === 'pendente' && cleanDate <= today
        });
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
