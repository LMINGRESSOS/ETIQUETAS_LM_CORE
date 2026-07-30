const express = require('express');
const router = express.Router();
const db = require('../database');
const auth = require('../auth');

// Middleware de autenticação
router.use(auth.authMiddleware.bind(auth));

// GET /api/blocagem/previsao?month=YYYY-MM
// Retorna a previsão para o mês informado (ou mês atual)
router.get('/previsao', async (req, res) => {
    try {
        const month = req.query.month || new Date().toISOString().slice(0, 7); // YYYY-MM

        const row = await db.get(
            'SELECT * FROM blocagem_previsoes WHERE month = ?',
            [month]
        );

        if (row) {
            res.json({
                month: row.month,
                tipo_2: row.tipo_2 || 0,
                tipo_5: row.tipo_5 || 0,
                tipo_10: row.tipo_10 || 0,
                tipo_bloco: row.tipo_bloco || 0,
                tipo_moedas: row.tipo_moedas || 0,
                uploaded_at: row.uploaded_at,
                uploaded_by: row.uploaded_by
            });
        } else {
            res.json({
                month,
                tipo_2: 0,
                tipo_5: 0,
                tipo_10: 0,
                tipo_bloco: 0,
                tipo_moedas: 0,
                uploaded_at: null,
                uploaded_by: null
            });
        }
    } catch (error) {
        console.error('Erro ao buscar previsão:', error);
        res.status(500).json({ error: 'Erro ao buscar previsão' });
    }
});


// GET /api/blocagem/status
// Retorna a previsão do mês e a contagem universal de etiquetas ativas no sistema
router.get('/status', async (req, res) => {
    try {
        const month = req.query.month || new Date().toISOString().slice(0, 7); // YYYY-MM
        
        // Buscar previsão
        const previsaoRow = await db.get(
            'SELECT * FROM blocagem_previsoes WHERE month = ?',
            [month]
        );
        
        // Buscar contagem de etiquetas (ignorando criador, universal)
        // Filtra pelo mês solicitado e aplica regra de status de blocagem
        const monthStart = month + '-01T00:00:00';
        const [yearStr, monthStr] = month.split('-');
        const lastDay = new Date(parseInt(yearStr), parseInt(monthStr), 0).getDate();
        const monthEnd = month + '-' + String(lastDay).padStart(2, '0') + 'T23:59:59';

        const allLabels = await db.all(`
            SELECT * 
            FROM labels 
            WHERE deleted_at IS NULL 
            AND created_at >= ?
            AND created_at <= ?
            AND created_at >= '2026-04-27T00:00:00'
        `, [monthStart, monthEnd]);

        const sistemaCounts = {
            tipo_2: 0,
            tipo_5: 0,
            tipo_10: 0,
            tipo_bloco: 0,
            tipo_moedas: 0
        };

        const montadaCounts = {
            tipo_2: 0,
            tipo_5: 0,
            tipo_10: 0,
            tipo_bloco: 0,
            tipo_moedas: 0
        };

        allLabels.forEach(row => {
            // Regra de Contagem Universal de Blocagem (Igual ao frontend):
            // Contar as etiquetas ativas geradas no mês (Disponíveis + Em Montagem).
            // Excluir consumidas e desfeitas.
            const status = row.status ? row.status.toLowerCase() : '';
            if (status === 'consumida' || status === 'desfeita') return;

            const t = String(row.note_type).toLowerCase();
            const isMontada = status === 'montada';
            
            if (t === '2') { sistemaCounts.tipo_2++; if (isMontada) montadaCounts.tipo_2++; }
            else if (t === '5') { sistemaCounts.tipo_5++; if (isMontada) montadaCounts.tipo_5++; }
            else if (t === '10') { sistemaCounts.tipo_10++; if (isMontada) montadaCounts.tipo_10++; }
            else if (t === 'bloco') { sistemaCounts.tipo_bloco++; if (isMontada) montadaCounts.tipo_bloco++; }
            else if (t === 'moedas') { sistemaCounts.tipo_moedas++; if (isMontada) montadaCounts.tipo_moedas++; }
        });

        res.json({
            previsao: previsaoRow || {
                month, tipo_2: 0, tipo_5: 0, tipo_10: 0, tipo_bloco: 0, tipo_moedas: 0
            },
            sistema: sistemaCounts,
            montada: montadaCounts
        });

    } catch (error) {
        console.error('Erro ao buscar status da blocagem:', error);
        res.status(500).json({ error: 'Erro ao buscar status da blocagem' });
    }
});

// POST /api/blocagem/previsao
// Salva/atualiza a previsão para um mês ou vários (upsert)
router.post('/previsao', async (req, res) => {
    try {
        const previsoes = Array.isArray(req.body) ? req.body : [req.body];
        
        for (const item of previsoes) {
            if (!item.month || !/^\d{4}-\d{2}$/.test(item.month)) {
                return res.status(400).json({ error: `Mês inválido: ${item.month}. Formato: YYYY-MM` });
            }
        }

        await Promise.all(previsoes.map(async (item) => {
            const { month, tipo_2, tipo_5, tipo_10, tipo_bloco, tipo_moedas } = item;

            // Verificar se já existe previsão para esse mês
            const existing = await db.get(
                'SELECT * FROM blocagem_previsoes WHERE month = ?',
                [month]
            );

            if (existing) {
                // Atualizar
                await db.run(
                    `UPDATE blocagem_previsoes SET tipo_2 = ?, tipo_5 = ?, tipo_10 = ?, tipo_bloco = ?, tipo_moedas = ?, uploaded_at = CURRENT_TIMESTAMP, uploaded_by = ? WHERE month = ?`,
                    [tipo_2 || 0, tipo_5 || 0, tipo_10 || 0, tipo_bloco || 0, tipo_moedas || 0, req.user.username, month]
                );
            } else {
                // Inserir
                await db.run(
                    `INSERT INTO blocagem_previsoes (month, tipo_2, tipo_5, tipo_10, tipo_bloco, tipo_moedas, uploaded_at, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)`,
                    [month, tipo_2 || 0, tipo_5 || 0, tipo_10 || 0, tipo_bloco || 0, tipo_moedas || 0, req.user.username]
                );
            }
        }));

        res.json({ success: true, message: 'Previsão salva com sucesso' });
    } catch (error) {
        console.error('Erro ao salvar previsão:', error);
        res.status(500).json({ error: 'Erro ao salvar previsão' });
    }
});

module.exports = router;
