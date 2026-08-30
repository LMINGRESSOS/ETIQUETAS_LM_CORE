const express = require('express');
const router = express.Router();
const authService = require('../auth');
const db = require('../database');
const { v4: uuidv4 } = require('uuid');

router.use(authService.authMiddleware.bind(authService));

// Listar extrato (com filtro de data opcional)
router.get('/', async (req, res) => {
    try {
        const { start_date, end_date } = req.query;
        let query = 'SELECT * FROM extrato_financeiro';
        let params = [];
        let conditions = [];

        if (start_date) {
            conditions.push('date(date) >= date(?)');
            params.push(start_date);
        }
        if (end_date) {
            conditions.push('date(date) <= date(?)');
            params.push(end_date);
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
        const { type, amount, description, date } = req.body;
        const id = uuidv4();
        const username = req.user.username;
        const created_at = new Date().toISOString();

        await db.run(
            'INSERT INTO extrato_financeiro (id, type, amount, description, date, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [id, type, amount, description, date, username, created_at]
        );

        res.json({ success: true, id });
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
