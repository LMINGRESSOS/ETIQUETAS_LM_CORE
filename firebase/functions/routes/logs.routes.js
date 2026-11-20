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
      SELECT a.* 
      FROM audit_logs a 
      WHERE 1=1
    `;
        const params = [];

        if (user_id) {
            sql += ' AND a.user_id = ?';
            // user_id é gravado como número (ou 'system'); query string chega como texto
            params.push(/^\d+$/.test(String(user_id)) ? Number(user_id) : user_id);
        }

        if (action) {
            sql += ' AND a.action = ?';
            params.push(action);
        }

        if (entity_type) {
            sql += ' AND a.entity_type = ?';
            params.push(entity_type);
        }

        // a.timestamp é Timestamp nativo do Firestore: comparar com string não casa nada.
        // Usar Date com o dia local do Brasil (UTC-3).
        const startDt = start_date ? new Date(`${start_date}T00:00:00-03:00`) : null;
        const endDt = end_date ? new Date(`${end_date}T23:59:59.999-03:00`) : null;

        if (startDt && !isNaN(startDt.getTime())) {
            sql += ' AND a.timestamp >= ?';
            params.push(startDt);
        }

        if (endDt && !isNaN(endDt.getTime())) {
            sql += ' AND a.timestamp <= ?';
            params.push(endDt);
        }

        sql += ' ORDER BY a.timestamp DESC LIMIT 500';

        const logs = await db.all(sql, params);

        const users = await db.all('SELECT id, username FROM users');
        const userMap = new Map();
        users.forEach(u => userMap.set(String(u.id), u.username));

        const mappedLogs = logs.map(log => ({
            ...log,
            username: log.user_id === 'system' ? 'Sistema' : (userMap.get(String(log.user_id)) || 'Unknown')
        }));

        res.json(mappedLogs);
    } catch (error) {
        console.error('Erro ao listar logs:', error);
        res.status(500).json({ error: 'Erro ao listar logs' });
    }
});

module.exports = router;
