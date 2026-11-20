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

        // Compatibilidade com SQLite/Firestore Fallback: usar date() para contornar problemas de tipos mistos
        if (start_date && end_date) {
            dateFilter = `WHERE date(created_at) >= date(?) AND date(created_at) <= date(?)`;
            params.push(start_date, end_date);
        } else if (start_date) {
            dateFilter = `WHERE date(created_at) >= date(?)`;
            params.push(start_date);
        } else if (end_date) {
            dateFilter = `WHERE date(created_at) <= date(?)`;
            params.push(end_date);
        }

        // Include event_id in all queries for proper grouping
        let montagensRaw = [];
        let desmontagensRaw = [];

        // Helper to fetch in chunks without OR clauses to hit native Firestore IN
        const fetchInChunks = async (tableName, ids, names, selectFields) => {
            let results = [];
            
            // Fetch by IDs (chunks of 10)
            if (ids && ids.length > 0) {
                const uniqueIds = [...new Set(ids)];
                for (let i = 0; i < uniqueIds.length; i += 10) {
                    const chunk = uniqueIds.slice(i, i + 10);
                    const placeholders = chunk.map(() => '?').join(',');
                    const chunkResults = await db.all(`SELECT ${selectFields} FROM ${tableName} WHERE event_id IN (${placeholders})`, chunk);
                    results = results.concat(chunkResults);
                }
            }
            
            // Fetch by names (ONLY for legacy records without event_id to respect SSID segregation)
            if (names && names.length > 0) {
                const uniqueNames = [...new Set(names)];
                for (let i = 0; i < uniqueNames.length; i += 10) {
                    const chunk = uniqueNames.slice(i, i + 10);
                    const placeholders = chunk.map(() => '?').join(',');
                    const chunkResults = await db.all(`SELECT ${selectFields} FROM ${tableName} WHERE event_name IN (${placeholders})`, chunk);
                    results = results.concat(chunkResults.filter(r => !r.event_id));
                }
            }
            
            // Deduplicate by document ID
            const seen = new Set();
            return results.filter(r => {
                const key = r.id ? String(r.id) : `${r.event_id || ''}-${r.event_name || ''}-${r.created_at || ''}`;
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
            });
        };

        const assemblyFields = 'id, event_name, event_id, total_value, client_name, created_at, manager_ids, event_parameters, status, box_data, loose_change';
        const disassemblyFields = 'id, event_name, event_id, total_value, is_total, justification, created_at, status';

        if (date_type === 'desmontagem' && start_date && end_date) {
            desmontagensRaw = await db.all(`SELECT ${disassemblyFields} FROM disassemblies ${dateFilter}`, params);
            const eventIds = desmontagensRaw.map(d => d.event_id).filter(Boolean);
            const eventNames = desmontagensRaw.filter(d => !d.event_id).map(d => d.event_name).filter(Boolean);
            montagensRaw = await fetchInChunks('assemblies', eventIds, eventNames, assemblyFields);
        } else if (date_type === 'montagem' && start_date && end_date) {
            montagensRaw = await db.all(`SELECT ${assemblyFields} FROM assemblies ${dateFilter}`, params);
            const eventIds = montagensRaw.map(m => m.event_id).filter(Boolean);
            const eventNames = montagensRaw.filter(m => !m.event_id).map(m => m.event_name).filter(Boolean);
            desmontagensRaw = await fetchInChunks('disassemblies', eventIds, eventNames, disassemblyFields);
        } else {
            if (!dateFilter) {
                // Performance: run queries in parallel (com LIMIT para evitar full-scan)
                [montagensRaw, desmontagensRaw] = await Promise.all([
                    db.all(`SELECT ${assemblyFields} FROM assemblies ORDER BY created_at DESC LIMIT 500`),
                    db.all(`SELECT ${disassemblyFields} FROM disassemblies ORDER BY created_at DESC LIMIT 500`)
                ]);
            } else {
                // Performance: run queries in parallel
                const [activeMontagens, activeDesmontagens] = await Promise.all([
                    db.all(`SELECT event_name, event_id, created_at FROM assemblies ${dateFilter}`, params),
                    db.all(`SELECT event_name, event_id, created_at FROM disassemblies ${dateFilter}`, params)
                ]);
                
                console.log(`[FLUXO DEBUG] dateFilter=${dateFilter}, params=${JSON.stringify(params)}`);
                console.log(`[FLUXO DEBUG] activeMontagens=${activeMontagens.length}, activeDesmontagens=${activeDesmontagens.length}`);
                
                const activeEventIds = new Set();
                const activeEventNames = new Set();
                activeMontagens.forEach(m => { if (m.event_id) activeEventIds.add(m.event_id); else if (m.event_name) activeEventNames.add(m.event_name); });
                activeDesmontagens.forEach(d => { if (d.event_id) activeEventIds.add(d.event_id); else if (d.event_name) activeEventNames.add(d.event_name); });

                const ids = Array.from(activeEventIds);
                const names = Array.from(activeEventNames);

                [montagensRaw, desmontagensRaw] = await Promise.all([
                    fetchInChunks('assemblies', ids, names, assemblyFields),
                    fetchInChunks('disassemblies', ids, names, disassemblyFields)
                ]);
                console.log(`[FLUXO DEBUG] ids length: ${ids.length}, names length: ${names.length}`);
                console.log(`[FLUXO DEBUG] montagensRaw: ${montagensRaw.length}, desmontagensRaw: ${desmontagensRaw.length}`);
            }
        }

        console.log(`[FLUXO DEBUG] Pre-grouping: montagens=${montagensRaw.length}, desmontagens=${desmontagensRaw.length}`);

        const activeEventIds = new Set();
        const activeEventNames = new Set();
        montagensRaw.forEach(m => { if (m.event_id) activeEventIds.add(m.event_id); else if (m.event_name) activeEventNames.add(m.event_name); });
        desmontagensRaw.forEach(d => { if (d.event_id) activeEventIds.add(d.event_id); else if (d.event_name) activeEventNames.add(d.event_name); });

        // Group by event_id (UUID) instead of event_name to avoid collisions
        // For legacy records without event_id, fall back to event_name grouping
        montagensRaw = montagensRaw.filter(m => m.status !== 'cancelado' && m.status !== 'parcial');
        desmontagensRaw = desmontagensRaw.filter(d => d.status !== 'cancelado' && d.status !== 'parcial');
        const getGroupKey = (record) => record.event_id || `name:${(record.event_name || 'Sem Nome').trim()}`;

        // Deduplicar por ID do documento (NUNCA por event_id, para não descartar múltiplas montagens/desmontagens do mesmo evento)
        montagensRaw = Array.from(new Map(montagensRaw.map((m, idx) => [m.id || `m_${idx}`, m])).values());
        desmontagensRaw = Array.from(new Map(desmontagensRaw.map((d, idx) => [d.id || `d_${idx}`, d])).values());
        const montagensGrouped = {};
        for(const m of montagensRaw) {
             const key = getGroupKey(m);
             const name = m.event_name ? String(m.event_name).trim() : 'Sem Nome';
             if(!montagensGrouped[key]) {
                 montagensGrouped[key] = { event_name: name, event_id: m.event_id || null, total_montado: 0, client_name: m.client_name || null, last_updated: m.created_at, manager_ids: [] };
             }
             // Respeitar m.total_value como fonte da verdade (Soberania do Valor Manual).
             // Só usar soma de box_data (sem duplicar loose_change, pois b.subtotal já o inclui) caso total_value não esteja definido.
             let valMontado = parseFloat(m.total_value);
             if (!(valMontado > 0)) {
                 try {
                     const bd = m.box_data ? (typeof m.box_data === 'string' ? JSON.parse(m.box_data) : m.box_data) : [];
                     if (Array.isArray(bd) && bd.length > 0) {
                         valMontado = bd.reduce((acc, b) => acc + (parseFloat(b.subtotal) || 0), 0);
                     }
                 } catch(e) { valMontado = 0; }
             }
             montagensGrouped[key].total_montado += (valMontado || 0);
             if (m.client_name && !montagensGrouped[key].client_name) montagensGrouped[key].client_name = m.client_name;
             
             let mIdsRaw = m.manager_ids;
             let mEventDate = null;
             if (!mIdsRaw && m.event_parameters) {
                 try {
                     const params = typeof m.event_parameters === 'string' ? JSON.parse(m.event_parameters) : m.event_parameters;
                     if (params.manager_ids) mIdsRaw = JSON.stringify(params.manager_ids);
                     if (params.event_date) mEventDate = params.event_date;
                 } catch(e) {}
             } else if (m.event_parameters) {
                 try {
                     const params = typeof m.event_parameters === 'string' ? JSON.parse(m.event_parameters) : m.event_parameters;
                     if (params.event_date) mEventDate = params.event_date;
                 } catch(e) {}
             }
             if (mIdsRaw && montagensGrouped[key].manager_ids.length === 0) {
                 try {
                     const ids = JSON.parse(mIdsRaw);
                     if (Array.isArray(ids)) {
                         montagensGrouped[key].manager_ids = ids.map(id => String(id));
                     }
                 } catch(e) {}
             }

             // Prioriza a data informada no parâmetro do evento (YYYY-MM-DD), senão usa a data de criação
             let effectiveDate = m.created_at;
             if (mEventDate) {
                 // Converte 'YYYY-MM-DD' para timestamp ISO para ficar compatível com a ordenação
                 const parts = mEventDate.split('-');
                 if (parts.length === 3) {
                     effectiveDate = new Date(parseInt(parts[0]), parseInt(parts[1])-1, parseInt(parts[2]), 12, 0, 0).toISOString();
                 }
             }

             if (effectiveDate && (!montagensGrouped[key].last_updated || new Date(effectiveDate) > new Date(montagensGrouped[key].last_updated))) {
                 montagensGrouped[key].last_updated = effectiveDate;
             }
        }

        const desmontagensGrouped = {};
        const justificativasMap = {};
        for(const d of desmontagensRaw) {
             const key = getGroupKey(d);
             const name = d.event_name ? String(d.event_name).trim() : 'Sem Nome';
             if(!desmontagensGrouped[key]) {
                 desmontagensGrouped[key] = { event_name: name, event_id: d.event_id || null, total_desmontado: 0, is_finalized: false, last_updated: d.created_at };
                 justificativasMap[key] = [];
             }
             desmontagensGrouped[key].total_desmontado += parseFloat(d.total_value || 0);
             if (d.created_at && (!desmontagensGrouped[key].last_updated || new Date(d.created_at) > new Date(desmontagensGrouped[key].last_updated))) {
                 desmontagensGrouped[key].last_updated = d.created_at;
             }
             if (d.is_total == 1 || d.is_total == true || (d.justification && d.justification.trim() !== '')) {
                 desmontagensGrouped[key].is_finalized = true;
             }
             if (d.justification && d.justification.trim() !== '') {
                 justificativasMap[key].push(d.justification.trim());
             }
        }

        // Obter observações dos eventos
        const eventIds = Array.from(activeEventIds).filter(Boolean);
        const eventNames = Array.from(activeEventNames).filter(Boolean);
        
        const observacoesRaw = await fetchInChunks('fluxo_observations', eventIds, eventNames, 'id, event_name, event_id, observation');
        const observacaoMap = {};
        observacoesRaw.forEach(obs => {
            // Segregação estrita por SSID: se a observação tem event_id, indexar APENAS pelo event_id
            if (obs.event_id) {
                observacaoMap[obs.event_id] = obs.observation;
            } else if (obs.event_name) {
                observacaoMap[`name:${String(obs.event_name).trim()}`] = obs.observation;
            }
        });

        const fluxoMap = {};

        // Inserir montagens
        for (const [key, m] of Object.entries(montagensGrouped)) {
            const obsVal = m.event_id
                ? (observacaoMap[m.event_id] || '')
                : (observacaoMap[`name:${m.event_name}`] || '');
            fluxoMap[key] = {
                event_name: m.event_name,
                event_id: m.event_id || null,
                client_name: m.client_name || null,
                total_montado: m.total_montado || 0,
                total_desmontado: 0,
                is_finalized: false,
                last_updated: m.last_updated || new Date().toISOString(),
                observacao: obsVal,
                justificativas: justificativasMap[key] || [],
                manager_ids: m.manager_ids || []
            };
        }

        // Inserir/Atualizar desmontagens - match by event_id first; fallback by name ONLY when BOTH lack event_id
        for (const [key, d] of Object.entries(desmontagensGrouped)) {
            let targetKey = key;
            if (!fluxoMap[key]) {
                let matchingMontagem = null;
                
                if (d.event_id) {
                    matchingMontagem = Object.entries(fluxoMap).find(([k, v]) => v.event_id === d.event_id);
                } else if (d.event_name) {
                    // Só agrupar por nome se AMBOS os registros forem legados sem event_id
                    const cleanName = d.event_name.trim().toLowerCase();
                    matchingMontagem = Object.entries(fluxoMap).find(([k, v]) => 
                        !v.event_id && (v.event_name || '').trim().toLowerCase() === cleanName
                    );
                }
                
                if (matchingMontagem) targetKey = matchingMontagem[0];
            }

            if (!fluxoMap[targetKey]) {
                const obsVal = d.event_id
                    ? (observacaoMap[d.event_id] || '')
                    : (observacaoMap[`name:${d.event_name}`] || '');
                fluxoMap[targetKey] = {
                    event_name: d.event_name,
                    event_id: d.event_id || null,
                    total_montado: 0,
                    total_desmontado: d.total_desmontado,
                    is_finalized: d.is_finalized,
                    last_updated: d.last_updated || new Date().toISOString(),
                    observacao: obsVal,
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

        // UUID: buscar por event_id primeiro; só fazer fallback por event_name se o evento (e a observação) não tiverem event_id
        let existing = null;
        if (event_id) {
            existing = await db.get('SELECT id, event_id FROM fluxo_observations WHERE event_id = ?', [event_id]);
        } else {
            const byName = await db.all('SELECT id, event_id FROM fluxo_observations WHERE event_name = ?', [event_name]);
            existing = byName.find(o => !o.event_id) || null;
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

// TEMPORARY: Endpoint to find and optionally fix anomalies
router.post('/fix_anomalies', async (req, res) => {
    if (req.user.role !== 'master') return res.status(403).json({error: 'Acesso negado'});
    
    try {
        const { apply_fix } = req.body;
        
        let montagensRaw = await db.all('SELECT * FROM assemblies');
        let desmontagensRaw = await db.all('SELECT * FROM disassemblies');
        
        montagensRaw = montagensRaw.filter(m => m.status !== 'cancelado' && m.status !== 'parcial');
        desmontagensRaw = desmontagensRaw.filter(d => d.status !== 'cancelado' && d.status !== 'parcial');
        const getGroupKey = (record) => record.event_id || `name:${(record.event_name || 'Sem Nome').trim()}`;
        
        const montagensMap = {};
        for (const m of montagensRaw) {
            const key = getGroupKey(m);
            if (!montagensMap[key]) montagensMap[key] = { event_name: m.event_name, event_id: m.event_id, total: 0 };
            montagensMap[key].total += parseFloat(m.total_value || 0);
        }
        
        const desmontagensMap = {};
        for (const d of desmontagensRaw) {
            const key = getGroupKey(d);
            if (!desmontagensMap[key]) desmontagensMap[key] = { event_name: d.event_name, event_id: d.event_id, total: 0 };
            desmontagensMap[key].total += parseFloat(d.total_value || 0);
        }
        
        const allKeys = new Set([...Object.keys(montagensMap), ...Object.keys(desmontagensMap)]);
        const anomalies = [];
        
        for (const key of allKeys) {
            const m = montagensMap[key] || { event_name: '', event_id: null, total: 0 };
            const d = desmontagensMap[key] || { event_name: '', event_id: null, total: 0 };
            const event_name = m.event_name || d.event_name;
            const event_id = m.event_id || d.event_id;
            
            const diff = d.total - m.total;
            
            if (Math.abs(diff) >= 500) {
                anomalies.push({
                    event_name,
                    event_id,
                    montado: m.total,
                    desmontado: d.total,
                    diferenca: diff,
                    tipo: diff > 0 ? 'sobra' : 'quebra'
                });
                
                if (apply_fix) {
                    const adjustAmount = -diff;
                    await db.run(
                        `INSERT INTO disassemblies (event_name, event_id, total_value, justification, created_by) VALUES (?, ?, ?, ?, ?)`,
                        [event_name, event_id, adjustAmount, 'Ajuste de sistema para zerar discrepância legada', req.user.id]
                    );
                }
            }
        }
        
        res.json({ success: true, count: anomalies.length, anomalies, fixed: !!apply_fix });
    } catch(e) {
        res.status(500).json({ error: e.message });
    }
});

module.exports = router;
