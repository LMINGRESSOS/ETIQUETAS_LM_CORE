const express = require('express');
const router = express.Router();
const authService = require('../auth');
const { SERVER_SESSION_ID } = require('../auth');

// Login
router.post('/login', async (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({ error: 'Username e password são obrigatórios' });
    }

    const result = await authService.login(username, password);

    if (result.success) {
        // Incluir serverSessionId na resposta de login
        res.json({ ...result, serverSessionId: SERVER_SESSION_ID });
    } else {
        res.status(401).json({ error: result.message });
    }
});

// Verificar token
router.post('/verify', authService.authMiddleware.bind(authService), (req, res) => {
    // Prevent caching of verification result
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    // Incluir serverSessionId para o frontend verificar
    res.json({ valid: true, user: req.user, serverSessionId: SERVER_SESSION_ID });
});

module.exports = router;
