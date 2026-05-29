const express = require('express');
const router = express.Router();
const authService = require('../auth');
const db = require('../database');

// Todas as rotas requerem autenticaÃ§Ã£o
router.use(authService.authMiddleware.bind(authService));

// Obter resumo do fluxo financeiro por evento
router.get('/', async (req, res) => {
    try {
        const { start_date, end_date, date_type } = req.query;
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

        let montagensRaw = [];
        let desmontagensRaw = [];

        if (date_type === 'desmontagem' && start_date && end_date) {
            desmontagensRaw = await db.all(`SELECT event_name, total_value, is_total, justification, created_at FROM disassemblies ${dateFilter}`, params);
            const eventNames = desmontagensRaw.map(d => d.event_name).filter(Boolean);
            if (eventNames.length > 0) {
                const placeholders = eventNames.map(() => '?').join(',');
                montagensRaw = await db.all(`SELECT event_name, total_value, client_name, created_at FROM assemblies WHERE event_name IN (${placeholders})`, eventNames);
            }
        } else if (date_type === 'montagem' && start_date && end_date) {
            montagensRaw = await db.all(`SELECT event_name, total_value, client_name, created_at FROM assemblies ${dateFilter}`, params);
            const eventNames = montagensRaw.map(m => m.event_name).filter(Boolean);
            if (eventNames.length > 0) {
                const placeholders = eventNames.map(() => '?').join(',');
                desmontagensRaw = await db.all(`SELECT event_name, total_value, is_total, justification, created_at FROM disassemblies WHERE event_name IN (${placeholders})`, eventNames);
            }
        } else {
            if (!dateFilter) {
                // Se não há filtro de data, basta pegar tudo sem cláusula IN gigante
                montagensRaw = await db.all(`SELECT event_name, total_value, client_name, created_at FROM assemblies`);
                desmontagensRaw = await db.all(`SELECT event_name, total_value, is_total, justification, created_at FROM disassemblies`);
            } else {
                // Buscamos as movimentações dentro do período para identificar os eventos ativos
                const activeMontagens = await db.all(`SELECT event_name FROM assemblies ${dateFilter}`, params);
                const activeDesmontagens = await db.all(`SELECT event_name FROM disassemblies ${dateFilter}`, params);
                
                const activeEvents = new Set();
                activeMontagens.forEach(m => { if (m.event_name) activeEvents.add(m.event_name); });
                activeDesmontagens.forEach(d => { if (d.event_name) activeEvents.add(d.event_name); });

                if (activeEvents.size > 0) {
                    const eventNames = Array.from(activeEvents);
                    const placeholders = eventNames.map(() => '?').join(',');
                    montagensRaw = await db.all(`SELECT event_name, total_value, client_name, created_at FROM assemblies WHERE event_name IN (${placeholders})`, eventNames);
                    desmontagensRaw = await db.all(`SELECT event_name, total_value, is_total, justification, created_at FROM disassemblies WHERE event_name IN (${placeholders})`, eventNames);
                } else {
                    montagensRaw = [];
                    desmontagensRaw = [];
                }
            }
        }

        const montagensGrouped = {};
        for(const m of montagensRaw) {
             const name = m.event_name ? String(m.event_name).trim() : 'Sem Nome';
             if(!montagensGrouped[name]) {
                 montagensGrouped[name] = { event_name: name, total_montado: 0, client_name: m.client_name || null, last_updated: m.created_at };
             }
             montagensGrouped[name].total_montado += parseFloat(m.total_value || 0);
             if (m.client_name && !montagensGrouped[name].client_name) montagensGrouped[name].client_name = m.client_name;
             if (m.created_at && (!montagensGrouped[name].last_updated || new Date(m.created_at) > new Date(montagensGrouped[name].last_updated))) {
                 montagensGrouped[name].last_updated = m.created_at;
             }
        }

        const desmontagensGrouped = {};
        const justificativasMap = {};
        for(const d of desmontagensRaw) {
             const name = d.event_name ? String(d.event_name).trim() : 'Sem Nome';
             if(!desmontagensGrouped[name]) {
                 desmontagensGrouped[name] = { event_name: name, total_desmontado: 0, is_finalized: false };
                 justificativasMap[name] = [];
             }
             desmontagensGrouped[name].total_desmontado += parseFloat(d.total_value || 0);
             if (d.is_total == 1 || d.is_total == true || (d.justification && d.justification.trim() !== '')) {
                 desmontagensGrouped[name].is_finalized = true;
             }
             if (d.justification && d.justification.trim() !== '') {
                 justificativasMap[name].push(d.justification.trim());
             }
        }

        // Obter observaÃ§Ãµes dos eventos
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
                client_name: m.client_name || null,
                total_montado: m.total_montado || 0,
                total_desmontado: 0,
                is_finalized: false,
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
                    total_desmontado: d.total_desmontado,
                    is_finalized: d.is_finalized,
                    last_updated: new Date().toISOString(),
                    observacao: observacaoMap[d.event_name] || '',
                    justificativas: justificativasMap[d.event_name] || []
                };
            } else {
                fluxoMap[d.event_name].total_desmontado = d.total_desmontado;
                fluxoMap[d.event_name].is_finalized = d.is_finalized;
                fluxoMap[d.event_name].justificativas = justificativasMap[d.event_name] || [];
            }
        } 

        // Calcular diferenÃ§a (Desmontado - Montado)
        const results = Object.values(fluxoMap).map(item => {
            item.diferenca = item.total_desmontado - item.total_montado;
            return item;
        });

        // Ordenar por data da Ãºltima movimentaÃ§Ã£o (mais recente primeiro)
        results.sort((a, b) => new Date(b.last_updated) - new Date(a.last_updated));

        res.json(results);
    } catch (error) {
        console.error('Erro ao calcular fluxo financeiro:', error);
        res.status(500).json({ error: 'Erro ao calcular fluxo financeiro' });
    }
});

// POST /api/fluxo/observacao
// Salva ou atualiza a observaÃ§Ã£o de um evento no fluxo
router.post('/observacao', async (req, res) => {
    try {
        const { event_name, observation } = req.body;

        if (!event_name) {
            return res.status(400).json({ error: 'event_name Ã© obrigatÃ³rio' });
        }

        // Verificar se jÃ¡ existe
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

        res.json({ success: true, message: 'ObservaÃ§Ã£o salva com sucesso' });
    } catch (error) {
        console.error('Erro ao salvar observaÃ§Ã£o:', error);
        res.status(500).json({ error: 'Erro ao salvar observaÃ§Ã£o' });
    }
});

module.exports = router;


