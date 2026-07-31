const express = require('express');
const router = express.Router();
const authService = require('../auth');
const db = require('../database');

// Todas as rotas requerem autenticação
router.use(authService.authMiddleware.bind(authService));

// Obter resumo do fluxo financeiro por evento
router.get('/', async (req, res) => {
    try {
        const { start_date, end_date, date_type } = req.query;
        let dateFilter = '';
        const params = [];

        // Performance: usar comparações de string ISO ao invés de DATE() para filtro nativo Firestore
        if (start_date && end_date) {
            dateFilter = `WHERE created_at >= ? AND created_at <= ?`;
            params.push(start_date + 'T00:00:00', end_date + 'T23:59:59');
        } else if (start_date) {
            dateFilter = `WHERE created_at >= ?`;
            params.push(start_date + 'T00:00:00');
        } else if (end_date) {
            dateFilter = `WHERE created_at <= ?`;
            params.push(end_date + 'T23:59:59');
        }

        // Include event_id in all queries for proper grouping
        let montagensRaw = [];
        let desmontagensRaw = [];

        if (date_type === 'desmontagem' && start_date && end_date) {
            desmontagensRaw = await db.all(`SELECT event_name, event_id, total_value, is_total, justification, created_at FROM disassemblies ${dateFilter}`, params);
            // UUID: Cross-reference by event_id first, fallback to event_name
            const eventIds = desmontagensRaw.map(d => d.event_id).filter(Boolean);
            const eventNames = desmontagensRaw.filter(d => !d.event_id).map(d => d.event_name).filter(Boolean);
            const orClauses = [];
            const queryParams = [];
            if (eventIds.length > 0) {
                orClauses.push(`event_id IN (${eventIds.map(() => '?').join(',')})`);
                queryParams.push(...eventIds);
            }
            if (eventNames.length > 0) {
                orClauses.push(`event_name IN (${eventNames.map(() => '?').join(',')})`);
                queryParams.push(...eventNames);
            }
            if (orClauses.length > 0) {
                montagensRaw = await db.all(`SELECT event_name, event_id, total_value, client_name, created_at FROM assemblies WHERE ${orClauses.join(' OR ')}`, queryParams);
            }
        } else if (date_type === 'montagem' && start_date && end_date) {
            montagensRaw = await db.all(`SELECT event_name, event_id, total_value, client_name, created_at FROM assemblies ${dateFilter}`, params);
            // UUID: Cross-reference by event_id first, fallback to event_name
            const eventIds = montagensRaw.map(m => m.event_id).filter(Boolean);
            const eventNames = montagensRaw.filter(m => !m.event_id).map(m => m.event_name).filter(Boolean);
            const orClauses = [];
            const queryParams = [];
            if (eventIds.length > 0) {
                orClauses.push(`event_id IN (${eventIds.map(() => '?').join(',')})`);
                queryParams.push(...eventIds);
            }
            if (eventNames.length > 0) {
                orClauses.push(`event_name IN (${eventNames.map(() => '?').join(',')})`);
                queryParams.push(...eventNames);
            }
            if (orClauses.length > 0) {
                desmontagensRaw = await db.all(`SELECT event_name, event_id, total_value, is_total, justification, created_at FROM disassemblies WHERE ${orClauses.join(' OR ')}`, queryParams);
            }
        } else {
            if (!dateFilter) {
                // Performance: run queries in parallel
                [montagensRaw, desmontagensRaw] = await Promise.all([
                    db.all(`SELECT event_name, event_id, total_value, client_name, created_at FROM assemblies`),
                    db.all(`SELECT event_name, event_id, total_value, is_total, justification, created_at FROM disassemblies`)
                ]);
            } else {
                // Performance: run queries in parallel
                const [activeMontagens, activeDesmontagens] = await Promise.all([
                    db.all(`SELECT event_name, event_id FROM assemblies ${dateFilter}`, params),
                    db.all(`SELECT event_name, event_id FROM disassemblies ${dateFilter}`, params)
                ]);
                
                // UUID: collect both event_ids and event_names
                const activeEventIds = new Set();
                const activeEventNames = new Set();
                activeMontagens.forEach(m => { if (m.event_id) activeEventIds.add(m.event_id); else if (m.event_name) activeEventNames.add(m.event_name); });
                activeDesmontagens.forEach(d => { if (d.event_id) activeEventIds.add(d.event_id); else if (d.event_name) activeEventNames.add(d.event_name); });

                const orClauses = [];
                const queryParams = [];
                if (activeEventIds.size > 0) {
                    const ids = Array.from(activeEventIds);
                    orClauses.push(`event_id IN (${ids.map(() => '?').join(',')})`);
                    queryParams.push(...ids);
                }
                if (activeEventNames.size > 0) {
                    const names = Array.from(activeEventNames);
                    orClauses.push(`event_name IN (${names.map(() => '?').join(',')})`);
                    queryParams.push(...names);
                }

                if (orClauses.length > 0) {
                    const whereClause = `WHERE ${orClauses.join(' OR ')}`;
                    // Performance: run queries in parallel
                    [montagensRaw, desmontagensRaw] = await Promise.all([
                        db.all(`SELECT event_name, event_id, total_value, client_name, created_at FROM assemblies ${whereClause}`, queryParams),
                        db.all(`SELECT event_name, event_id, total_value, is_total, justification, created_at FROM disassemblies ${whereClause}`, queryParams)
                    ]);
                }
            }
        }

        // Group by event_id (UUID) instead of event_name to avoid collisions
        // For legacy records without event_id, fall back to event_name grouping
        const getGroupKey = (record) => record.event_id || `name:${(record.event_name || 'Sem Nome').trim()}`;

        const montagensGrouped = {};
        for(const m of montagensRaw) {
             const key = getGroupKey(m);
             const name = m.event_name ? String(m.event_name).trim() : 'Sem Nome';
             if(!montagensGrouped[key]) {
                 montagensGrouped[key] = { event_name: name, event_id: m.event_id || null, total_montado: 0, client_name: m.client_name || null, last_updated: m.created_at };
             }
             montagensGrouped[key].total_montado += parseFloat(m.total_value || 0);
             if (m.client_name && !montagensGrouped[key].client_name) montagensGrouped[key].client_name = m.client_name;
             if (m.created_at && (!montagensGrouped[key].last_updated || new Date(m.created_at) > new Date(montagensGrouped[key].last_updated))) {
                 montagensGrouped[key].last_updated = m.created_at;
             }
        }

        const desmontagensGrouped = {};
        const justificativasMap = {};
        for(const d of desmontagensRaw) {
             const key = getGroupKey(d);
             const name = d.event_name ? String(d.event_name).trim() : 'Sem Nome';
             if(!desmontagensGrouped[key]) {
                 desmontagensGrouped[key] = { event_name: name, event_id: d.event_id || null, total_desmontado: 0, is_finalized: false };
                 justificativasMap[key] = [];
             }
             desmontagensGrouped[key].total_desmontado += parseFloat(d.total_value || 0);
             if (d.is_total == 1 || d.is_total == true || (d.justification && d.justification.trim() !== '')) {
                 desmontagensGrouped[key].is_finalized = true;
             }
             if (d.justification && d.justification.trim() !== '') {
                 justificativasMap[key].push(d.justification.trim());
             }
        }

        // Obter observações dos eventos
        const observacoesRaw = await db.all('SELECT event_name, event_id, observation FROM fluxo_observations');
        const observacaoMap = {};
        observacoesRaw.forEach(obs => {
            // Index by event_id and event_name for lookup
            if (obs.event_id) observacaoMap[obs.event_id] = obs.observation;
            if (obs.event_name) observacaoMap[`name:${String(obs.event_name).trim()}`] = obs.observation;
        });

        const fluxoMap = {};

        // Inserir montagens
        for (const [key, m] of Object.entries(montagensGrouped)) {
            fluxoMap[key] = {
                event_name: m.event_name,
                event_id: m.event_id || null,
                client_name: m.client_name || null,
                total_montado: m.total_montado || 0,
                total_desmontado: 0,
                is_finalized: false,
                last_updated: m.last_updated || new Date().toISOString(),
                observacao: observacaoMap[m.event_id] || observacaoMap[`name:${m.event_name}`] || '',
                justificativas: justificativasMap[key] || []
            };
        }

        // Inserir/Atualizar desmontagens - match by event_id first, then by name
        for (const [key, d] of Object.entries(desmontagensGrouped)) {
            // Try to find matching montagem entry
            let targetKey = key;
            if (!fluxoMap[key] && d.event_id) {
                // If no direct match, the disassembly has an event_id that might match a montagem
                const matchingMontagem = Object.entries(fluxoMap).find(([k, v]) => v.event_id && v.event_id === d.event_id);
                if (matchingMontagem) targetKey = matchingMontagem[0];
            }

            if (!fluxoMap[targetKey]) {
                fluxoMap[targetKey] = {
                    event_name: d.event_name,
                    event_id: d.event_id || null,
                    total_montado: 0,
                    total_desmontado: d.total_desmontado,
                    is_finalized: d.is_finalized,
                    last_updated: new Date().toISOString(),
                    observacao: observacaoMap[d.event_id] || observacaoMap[`name:${d.event_name}`] || '',
                    justificativas: justificativasMap[key] || []
                };
            } else {
                fluxoMap[targetKey].total_desmontado += d.total_desmontado;
                fluxoMap[targetKey].is_finalized = fluxoMap[targetKey].is_finalized || d.is_finalized;
                fluxoMap[targetKey].justificativas.push(...(justificativasMap[key] || []));
            }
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
        const { event_name, event_id, observation } = req.body;

        if (!event_name) {
            return res.status(400).json({ error: 'event_name é obrigatório' });
        }

        // UUID: buscar por event_id primeiro, fallback por event_name
        let existing = null;
        if (event_id) {
            existing = await db.get('SELECT id FROM fluxo_observations WHERE event_id = ?', [event_id]);
        }
        if (!existing) {
            existing = await db.get('SELECT id FROM fluxo_observations WHERE event_name = ?', [event_name]);
        }

        if (existing) {
            await db.run(
                'UPDATE fluxo_observations SET observation = ?, event_id = COALESCE(?, event_id), created_by = ?, created_at = CURRENT_TIMESTAMP WHERE id = ?',
                [observation, event_id || null, req.user.id, existing.id]
            );
        } else {
            await db.run(
                'INSERT INTO fluxo_observations (event_name, event_id, observation, created_by, created_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)',
                [event_name, event_id || null, observation, req.user.id]
            );
        }

        res.json({ success: true, message: 'Observação salva com sucesso' });
    } catch (error) {
        console.error('Erro ao salvar observação:', error);
        res.status(500).json({ error: 'Erro ao salvar observação' });
    }
});

module.exports = router;
