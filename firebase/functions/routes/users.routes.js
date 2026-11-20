const express = require('express');
const router = express.Router();
const authService = require('../auth');

// Todas as rotas requerem autenticação e role Master
router.use(authService.authMiddleware.bind(authService));
router.use(authService.roleMiddleware(['master']));

// Listar usuários
router.get('/', async (req, res) => {
    const result = await authService.listUsers();

    if (result.success) {
        res.json(result.users);
    } else {
        res.status(500).json({ error: result.message });
    }
});

// Criar novo usuário
router.post('/', async (req, res) => {
    const { username, password, role } = req.body;

    if (!username || !password || !role) {
        return res.status(400).json({ error: 'Username, password e role são obrigatórios' });
    }

    if (!['master', 'editor'].includes(role)) {
        return res.status(400).json({ error: 'Role deve ser master ou editor' });
    }

    const result = await authService.createUser(username, password, role);

    if (result.success) {
        const db = require('../database');
        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, 'create', 'user', result.userId, JSON.stringify({ username, role })]
        );

        res.status(201).json({ success: true, userId: result.userId });
    } else {
        res.status(400).json({ error: result.message });
    }
});

// Atualizar usuário
router.put('/:id', async (req, res) => {
    const rawId = String(req.params.id || '').trim();
    const userId = /^\d+$/.test(rawId) ? parseInt(rawId, 10) : rawId;
    const { username, password, role } = req.body;

    if (role !== undefined && !['master', 'editor'].includes(role)) {
        return res.status(400).json({ error: 'Role deve ser master ou editor' });
    }

    if (String(userId) === String(req.user.id) && role && role !== 'master') {
        return res.status(400).json({ error: 'Não é possível remover seu próprio privilégio de master' });
    }

    const result = await authService.updateUser(userId, { username, password, role });

    if (result.success) {
        const db = require('../database');
        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, 'update', 'user', userId, JSON.stringify({ username, role, passwordChanged: !!password })]
        );

        res.json({ success: true });
    } else {
        res.status(400).json({ error: result.message });
    }
});

// Deletar usuário
router.delete('/:id', async (req, res) => {
    const rawId = String(req.params.id || '').trim();
    const userId = /^\d+$/.test(rawId) ? parseInt(rawId, 10) : rawId;

    if (String(userId) === String(req.user.id)) {
        return res.status(400).json({ error: 'Não é possível deletar seu próprio usuário' });
    }

    const result = await authService.deleteUser(userId);

    if (result.success) {
        const db = require('../database');
        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id) VALUES (?, ?, ?, ?)',
            [req.user.id, 'delete', 'user', userId]
        );

        res.json({ success: true });
    } else {
        res.status(500).json({ error: result.message });
    }
});

module.exports = router;
