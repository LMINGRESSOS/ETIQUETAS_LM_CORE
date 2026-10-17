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
        const month = req.query.month || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 7); // YYYY-MM (horário de Brasília)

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
                tipo_moedas_miudas: row.tipo_moedas_miudas || 0,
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
                tipo_moedas_miudas: 0,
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
// Retorna a previsão do mês e a contagem real de etiquetas que estão atualmente no troco (montadas em trocos ativos)
router.get('/status', async (req, res) => {
    try {
        const month = req.query.month || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 7); // YYYY-MM (horário de Brasília)
        
        // Buscar previsão (leitura leve: 1 doc)
        const previsaoRow = await db.get(
            'SELECT * FROM blocagem_previsoes WHERE month = ?',
            [month]
        );
        
        // Buscar apenas etiquetas que estão no troco (status = 'montada' e não deletadas)
        const montadaLabels = await db.all(`
            SELECT note_type, status, event_id, event_name
            FROM labels 
            WHERE status = ? AND deleted_at IS NULL 
        `, ['montada']);

        // Verificar se algum event_id das etiquetas montadas já teve desmontagem finalizada (evitar etiquetas órfãs)
        const uniqueEventIds = [...new Set(montadaLabels.map(l => l.event_id).filter(Boolean))];
        const finalizedEventIds = new Set();

        for (let i = 0; i < uniqueEventIds.length; i += 30) {
            const chunk = uniqueEventIds.slice(i, i + 30);
            const placeholders = chunk.map(() => '?').join(',');
            const disRows = await db.all(
                `SELECT event_id, is_total, justification FROM disassemblies WHERE event_id IN (${placeholders})`,
                chunk
            );
            disRows.forEach(d => {
                if (d.is_total == 1 || (d.justification && String(d.justification).trim() !== '')) {
                    if (d.event_id) finalizedEventIds.add(d.event_id);
                }
            });
        }

        const sistemaCounts = {
            tipo_2: 0, tipo_5: 0, tipo_10: 0,
            tipo_bloco: 0, tipo_moedas: 0, tipo_moedas_miudas: 0
        };

        const montadaCounts = {
            tipo_2: 0, tipo_5: 0, tipo_10: 0,
            tipo_bloco: 0, tipo_moedas: 0, tipo_moedas_miudas: 0
        };

        montadaLabels.forEach(row => {
            if (row.event_id && finalizedEventIds.has(row.event_id)) return;

            const t = String(row.note_type || '').toLowerCase().trim();
            
            if (t === '2') { sistemaCounts.tipo_2++; montadaCounts.tipo_2++; }
            else if (t === '5') { sistemaCounts.tipo_5++; montadaCounts.tipo_5++; }
            else if (t === '10') { sistemaCounts.tipo_10++; montadaCounts.tipo_10++; }
            else if (t === 'bloco') { sistemaCounts.tipo_bloco++; montadaCounts.tipo_bloco++; }
            else if (t === 'moedas') { sistemaCounts.tipo_moedas++; montadaCounts.tipo_moedas++; }
            else if (t === 'moedas_miudas' || t === 'moedas miudas' || t === 'moedas miúdas') { sistemaCounts.tipo_moedas_miudas++; montadaCounts.tipo_moedas_miudas++; }
        });

        res.json({
            previsao: previsaoRow || {
                month, tipo_2: 0, tipo_5: 0, tipo_10: 0, tipo_bloco: 0, tipo_moedas: 0, tipo_moedas_miudas: 0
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
            const { month, tipo_2, tipo_5, tipo_10, tipo_bloco, tipo_moedas, tipo_moedas_miudas } = item;

            // Verificar se já existe previsão para esse mês
            const existing = await db.get(
                'SELECT * FROM blocagem_previsoes WHERE month = ?',
                [month]
            );

            if (existing) {
                // Atualizar
                await db.run(
                    `UPDATE blocagem_previsoes SET tipo_2 = ?, tipo_5 = ?, tipo_10 = ?, tipo_bloco = ?, tipo_moedas = ?, tipo_moedas_miudas = ?, uploaded_at = CURRENT_TIMESTAMP, uploaded_by = ? WHERE month = ?`,
                    [tipo_2 || 0, tipo_5 || 0, tipo_10 || 0, tipo_bloco || 0, tipo_moedas || 0, tipo_moedas_miudas || 0, req.user.username, month]
                );
            } else {
                // Inserir
                await db.run(
                    `INSERT INTO blocagem_previsoes (month, tipo_2, tipo_5, tipo_10, tipo_bloco, tipo_moedas, tipo_moedas_miudas, uploaded_at, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)`,
                    [month, tipo_2 || 0, tipo_5 || 0, tipo_10 || 0, tipo_bloco || 0, tipo_moedas || 0, tipo_moedas_miudas || 0, req.user.username]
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
