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
        let params = [];
        let conditions = [];

        // `date` é string 'YYYY-MM-DD': comparar como string (DATE() no adapter gera filtro Timestamp que nunca casa com string)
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
            // fallback if it fails for any reason
            results = [];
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
        const username = req.user.username;
        const created_at = new Date().toISOString();

        let numInstallments = 1;
        if (recurrence === 'mensal' && installments && parseInt(installments) > 1) {
            numInstallments = parseInt(installments);
        }

        const ids = [];
        const [y, m, d] = date.split('-').map(Number);

        for (let i = 0; i < numInstallments; i++) {
            const id = crypto.randomUUID();
            ids.push(id);
            
            let currentDesc = description;
            if (numInstallments > 1) {
                currentDesc = `${description} (${i + 1}/${numInstallments})`;
            }

            let currentM = m + i;
            let currentY = y;
            while (currentM > 12) {
                currentM -= 12;
                currentY++;
            }
            
            let daysInMonth = new Date(currentY, currentM, 0).getDate();
            let currentD = d > daysInMonth ? daysInMonth : d;
            
            let strM = String(currentM).padStart(2, '0');
            let strD = String(currentD).padStart(2, '0');
            let dateStr = `${currentY}-${strM}-${strD}`;

            await db.run(
                'INSERT INTO extrato_financeiro (id, type, amount, description, date, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                [id, type, amount, currentDesc, dateStr, username, created_at]
            );
        }

        res.json({ success: true, ids });
    } catch (error) {
        console.error('Erro ao adicionar transação:', error);
        res.status(500).json({ error: 'Erro interno' });
    }
});

// Excluir transação
router.delete('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        await db.run('DELETE FROM extrato_financeiro WHERE id = ?', [id]);
        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao excluir transação:', error);
        res.status(500).json({ error: 'Erro interno' });
    }
});

module.exports = router;
