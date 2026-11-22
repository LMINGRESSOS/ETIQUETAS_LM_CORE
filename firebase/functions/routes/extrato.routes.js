const express = require('express');
const router = express.Router();
const authService = require('../auth');
const db = require('../database');
const crypto = require('crypto');

router.use(authService.authMiddleware.bind(authService));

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

// Adicionar transação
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

        let numInstallments = 1;
        if (recurrence === 'mensal' && installments && parseInt(installments, 10) > 1) {
            numInstallments = Math.min(parseInt(installments, 10), 60);
        }

        const groupId = numInstallments > 1 ? crypto.randomUUID() : null;
        const ids = [];
        const [y, m, d] = date.trim().split('-').map(Number);

        for (let i = 0; i < numInstallments; i++) {
            const id = crypto.randomUUID();
            ids.push(id);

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

            await db.run(
                'INSERT INTO extrato_financeiro (id, type, amount, description, date, recurrence_group, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [id, type, parsedAmount, currentDesc, dateStr, groupId, username, created_at]
            );
        }

        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [
                req.user.id,
                'create',
                'extrato',
                ids[0],
                JSON.stringify({ type, amount: parsedAmount, description: description.trim(), date: date.trim(), installments: numInstallments })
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
