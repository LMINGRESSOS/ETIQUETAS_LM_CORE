const express = require('express');
const router = express.Router();
const authService = require('../auth');
const db = require('../database');

// Todas as rotas requerem autenticação e role Master
router.use(authService.authMiddleware.bind(authService));
router.use(authService.roleMiddleware(['master']));

// Listar logs de auditoria
router.get('/', async (req, res) => {
    try {
        const { user_id, action, entity_type, start_date, end_date } = req.query;

        let sql = `
      SELECT a.*, u.username 
      FROM audit_logs a 
      JOIN users u ON a.user_id = u.id 
      WHERE 1=1
    `;
        const params = [];

        if (user_id) {
            sql += ' AND a.user_id = ?';
            params.push(user_id);
        }

        if (action) {
            sql += ' AND a.action = ?';
            params.push(action);
        }

        if (entity_type) {
            sql += ' AND a.entity_type = ?';
            params.push(entity_type);
        }

        if (start_date) {
            sql += ' AND DATE(a.timestamp) >= DATE(?)';
            params.push(start_date);
        }

        if (end_date) {
            sql += ' AND DATE(a.timestamp) <= DATE(?)';
            params.push(end_date);
        }

        sql += ' ORDER BY a.timestamp DESC LIMIT 500';

        const logs = await db.all(sql, params);
        res.json(logs);
    } catch (error) {
        console.error('Erro ao listar logs:', error);
        res.status(500).json({ error: 'Erro ao listar logs' });
    }
});

module.exports = router;
