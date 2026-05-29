const express = require('express');
const router = express.Router();
const authService = require('../auth');
const db = require('../database');

// Todas as rotas requerem autenticação
router.use(authService.authMiddleware.bind(authService));

// Obter resumo do fluxo financeiro por evento
router.get('/', async (req, res) => {
    try {
        const { start_date, end_date } = req.query;
        let dateFilter = '';
        const params = [];

        if (start_date && end_date) {
            dateFilter = 'WHERE DATE(created_at) >= DATE(?) AND DATE(created_at) <= DATE(?)';
            params.push(start_date, end_date);
        } else if (start_date) {
            dateFilter = 'WHERE DATE(created_at) >= DATE(?)';
            params.push(start_date);
        } else if (end_date) {
            dateFilter = 'WHERE DATE(created_at) <= DATE(?)';
            params.push(end_date);
        }

        // Obter todas as montagens
        const montagensRaw = await db.all(`SELECT event_name, total_value, created_at FROM assemblies ${dateFilter}`, params);
        const montagensGrouped = {};
        for(const m of montagensRaw) {
             const name = m.event_name ? String(m.event_name).trim() : 'Sem Nome';
             if(!montagensGrouped[name]) {
                 montagensGrouped[name] = { event_name: name, total_montado: 0, last_updated: m.created_at };
             }
             montagensGrouped[name].total_montado += parseFloat(m.total_value || 0);
             if (m.created_at && (!montagensGrouped[name].last_updated || new Date(m.created_at) > new Date(montagensGrouped[name].last_updated))) {
                 montagensGrouped[name].last_updated = m.created_at;
             }
        }

        // Obter todas as desmontagens (inclui justificativa)
        const desmontagensRaw = await db.all(`SELECT event_name, total_value, justification, created_at FROM disassemblies ${dateFilter}`, params);
        const desmontagensGrouped = {};
        const justificativasMap = {};
        for(const d of desmontagensRaw) {
             const name = d.event_name ? String(d.event_name).trim() : 'Sem Nome';
             if(!desmontagensGrouped[name]) {
                 desmontagensGrouped[name] = { event_name: name, total_desmontado: 0 };
                 justificativasMap[name] = [];
             }
             desmontagensGrouped[name].total_desmontado += parseFloat(d.total_value || 0);
             if (d.justification && d.justification.trim() !== '') {
                 justificativasMap[name].push(d.justification.trim());
             }
        }

        // Obter observações dos eventos
        const observacoesRaw = await db.all('SELECT event_name, observation FROM fluxo_observations');
        const observacaoMap = {};
        observacoesRaw.forEach(obs => {
            if(obs.event_name) observacaoMap[String(obs.event_name).trim()] = obs.observation;
        });

        const fluxoMap = {};

        // Inserir montagens
        for (const m of Object.values(montagensGrouped)) {
            fluxoMap[m.event_name] = {
                event_name: m.event_name,
                total_montado: m.total_montado || 0,
                total_desmontado: 0,
                last_updated: m.last_updated || new Date().toISOString(),
                observacao: observacaoMap[m.event_name] || '',
                justificativas: justificativasMap[m.event_name] || []
            };
        }

        // Inserir/Atualizar desmontagens
        for (const d of Object.values(desmontagensGrouped)) {
            if (!fluxoMap[d.event_name]) {
                fluxoMap[d.event_name] = {
                    event_name: d.event_name,
                    total_montado: 0,
                    total_desmontado: 0,
                    last_updated: new Date().toISOString(),
                    observacao: observacaoMap[d.event_name] || '',
                    justificativas: justificativasMap[d.event_name] || []
                };
            }
            fluxoMap[d.event_name].total_desmontado = d.total_desmontado || 0;
            fluxoMap[d.event_name].justificativas = justificativasMap[d.event_name] || [];
        }

        // Calcular diferença (Desmontado - Montado)
        const results = Object.values(fluxoMap).map(item => {
            item.diferenca = item.total_desmontado - item.total_montado;
            return item;
        });

        // Ordenar por data da última movimentação (mais recente primeiro)
        results.sort((a, b) => new Date(b.last_updated) - new Date(a.last_updated));

        res.json(results);
    } catch (error) {
        console.error('Erro ao calcular fluxo financeiro:', error);
        res.status(500).json({ error: 'Erro ao calcular fluxo financeiro' });
    }
});

// POST /api/fluxo/observacao
// Salva ou atualiza a observação de um evento no fluxo
router.post('/observacao', async (req, res) => {
    try {
        const { event_name, observation } = req.body;

        if (!event_name) {
            return res.status(400).json({ error: 'event_name é obrigatório' });
        }

        // Verificar se já existe
        const existing = await db.get(
            'SELECT id FROM fluxo_observations WHERE event_name = ?',
            [event_name]
        );

        if (existing) {
            await db.run(
                'UPDATE fluxo_observations SET observation = ?, created_by = ?, created_at = CURRENT_TIMESTAMP WHERE event_name = ?',
                [observation, req.user.id, event_name]
            );
        } else {
            await db.run(
                'INSERT INTO fluxo_observations (event_name, observation, created_by, created_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP)',
                [event_name, observation, req.user.id]
            );
        }

        res.json({ success: true, message: 'Observação salva com sucesso' });
    } catch (error) {
        console.error('Erro ao salvar observação:', error);
        res.status(500).json({ error: 'Erro ao salvar observação' });
    }
});

module.exports = router;
