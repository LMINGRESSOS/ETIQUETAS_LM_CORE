const express = require('express');
const router = express.Router();
const authService = require('../auth');
const db = require('../database');

// Todas as rotas requerem autenticação
router.use(authService.authMiddleware.bind(authService));

// Converte qualquer timestamp/string para 'YYYY-MM-DD' no fuso de Brasília (UTC-3)
function toBrtDateStr(val) {
    if (!val) return null;
    const s = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const d = new Date(s);
    if (isNaN(d.getTime())) return null;
    return new Date(d.getTime() - 3 * 60 * 60 * 1000).toISOString().split('T')[0];
}

function shiftDateStr(yyyyMmDd, deltaDays) {
    const parts = String(yyyyMmDd || '').split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return yyyyMmDd;
    const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + deltaDays));
    return dt.toISOString().split('T')[0];
}

function extractAssemblyEventDate(m) {
    if (m && m.event_parameters) {
        try {
            const params = typeof m.event_parameters === 'string' ? JSON.parse(m.event_parameters) : m.event_parameters;
            if (params && params.event_date && /^\d{4}-\d{2}-\d{2}$/.test(String(params.event_date).trim())) {
                return String(params.event_date).trim();
            }
        } catch (e) {}
    }
    return toBrtDateStr(m ? m.created_at : null);
}

// Obter resumo do fluxo financeiro por evento
router.get('/', async (req, res) => {
    try {
        const { start_date, end_date } = req.query;
        // Modos suportados:
        // - 'evento' (padrão quando há filtro de data): data canônica única do evento (event_date || created_at da montagem), evitando dupla contagem entre meses
        // - 'montagem': data de criação da montagem
        // - 'desmontagem': data da última desmontagem do evento (regime de caixa)
        // - 'movimentacao': qualquer montagem OU desmontagem criada no período
        const date_type = req.query.date_type || 'evento';

        let dateFilter = '';
        const params = [];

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

        const inRange = (dStr) => {
            if (!dStr) return false;
            if (start_date && dStr < start_date) return false;
            if (end_date && dStr > end_date) return false;
            return true;
        };

        let montagensRaw = [];
        let desmontagensRaw = [];

        // Helper to fetch in chunks without OR clauses to hit native Firestore IN
        const fetchInChunks = async (tableName, ids, names, selectFields) => {
            let results = [];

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

            const seen = new Set();
            return results.filter(r => {
                const key = r.id ? String(r.id) : `${r.event_id || ''}-${r.event_name || ''}-${r.created_at || ''}`;
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
            });
        };

        const assemblyFields = 'id, event_name, event_id, total_value, client_name, created_at, manager_ids, event_parameters, status, box_data, loose_change';
        const disassemblyFields = 'id, event_name, event_id, total_value, is_total, justification, created_at, status, manager_ids';

        if (!dateFilter) {
            [montagensRaw, desmontagensRaw] = await Promise.all([
                db.all(`SELECT ${assemblyFields} FROM assemblies ORDER BY created_at DESC LIMIT 500`),
                db.all(`SELECT ${disassemblyFields} FROM disassemblies ORDER BY created_at DESC LIMIT 500`)
            ]);
        } else if (date_type === 'evento') {
            // Buscar montagens com margem de 60 dias antes de start_date (para capturar previsões criadas antes da data do evento)
            const wideParams = [];
            let wideFilter = '';
            if (start_date && end_date) {
                wideFilter = `WHERE date(created_at) >= date(?) AND date(created_at) <= date(?)`;
                wideParams.push(shiftDateStr(start_date, -60), shiftDateStr(end_date, 15));
            } else if (start_date) {
                wideFilter = `WHERE date(created_at) >= date(?)`;
                wideParams.push(shiftDateStr(start_date, -60));
            } else if (end_date) {
                wideFilter = `WHERE date(created_at) <= date(?)`;
                wideParams.push(shiftDateStr(end_date, 15));
            }

            const [candidateMontagens, periodDesmontagens] = await Promise.all([
                db.all(`SELECT ${assemblyFields} FROM assemblies ${wideFilter}`, wideParams),
                db.all(`SELECT ${disassemblyFields} FROM disassemblies ${dateFilter}`, params)
            ]);

            // Filtrar montagens cuja data efetiva do evento (event_date || created_at) cai exatamente no período
            const matchedMontagens = candidateMontagens.filter(m =>
                m.status !== 'cancelado' && m.status !== 'parcial' && m.status !== 'aguardando' &&
                inRange(extractAssemblyEventDate(m))
            );

            const eventIds = matchedMontagens.map(m => m.event_id).filter(Boolean);
            const eventNames = matchedMontagens.filter(m => !m.event_id).map(m => m.event_name).filter(Boolean);

            // Também verificar se há desmontagens no período que sejam órfãs (sem nenhuma montagem no banco)
            const candidateIdsSet = new Set(candidateMontagens.map(m => m.event_id).filter(Boolean));
            const candidateNamesSet = new Set(candidateMontagens.filter(m => !m.event_id && m.event_name).map(m => m.event_name.trim().toLowerCase()));
            const potentialOrphans = periodDesmontagens.filter(d => {
                if (d.event_id) return !candidateIdsSet.has(d.event_id);
                return d.event_name && !candidateNamesSet.has(d.event_name.trim().toLowerCase());
            });

            let orphanCheckMontagens = [];
            if (potentialOrphans.length > 0) {
                const oIds = potentialOrphans.map(d => d.event_id).filter(Boolean);
                const oNames = potentialOrphans.filter(d => !d.event_id).map(d => d.event_name).filter(Boolean);
                orphanCheckMontagens = await fetchInChunks('assemblies', oIds, oNames, assemblyFields);
            }
            const existingOrphanIds = new Set(orphanCheckMontagens.map(m => m.event_id).filter(Boolean));
            const existingOrphanNames = new Set(orphanCheckMontagens.filter(m => !m.event_id && m.event_name).map(m => m.event_name.trim().toLowerCase()));
            const trueOrphanDisassemblies = potentialOrphans.filter(d => {
                if (d.event_id) return !existingOrphanIds.has(d.event_id);
                return d.event_name && !existingOrphanNames.has(d.event_name.trim().toLowerCase());
            });

            // Buscar todas as montagens e desmontagens dos eventos selecionados (para somar parciais + complementos corretamente)
            const [fullMontagens, linkedDesmontagens] = await Promise.all([
                fetchInChunks('assemblies', eventIds, eventNames, assemblyFields),
                fetchInChunks('disassemblies', eventIds, eventNames, disassemblyFields)
            ]);

            montagensRaw = fullMontagens;
            desmontagensRaw = [...linkedDesmontagens, ...trueOrphanDisassemblies];
        } else if (date_type === 'desmontagem') {
            const disInPeriod = await db.all(`SELECT ${disassemblyFields} FROM disassemblies ${dateFilter}`, params);
            const eventIds = disInPeriod.map(d => d.event_id).filter(Boolean);
            const eventNames = disInPeriod.filter(d => !d.event_id).map(d => d.event_name).filter(Boolean);
            const [linkedMontagens, allEventDisassemblies] = await Promise.all([
                fetchInChunks('assemblies', eventIds, eventNames, assemblyFields),
                fetchInChunks('disassemblies', eventIds, eventNames, disassemblyFields)
            ]);
            montagensRaw = linkedMontagens;
            desmontagensRaw = allEventDisassemblies;
        } else if (date_type === 'montagem') {
            const monInPeriod = await db.all(`SELECT ${assemblyFields} FROM assemblies ${dateFilter}`, params);
            const eventIds = monInPeriod.map(m => m.event_id).filter(Boolean);
            const eventNames = monInPeriod.filter(m => !m.event_id).map(m => m.event_name).filter(Boolean);
            const [allEventMontagens, linkedDesmontagens] = await Promise.all([
                fetchInChunks('assemblies', eventIds, eventNames, assemblyFields),
                fetchInChunks('disassemblies', eventIds, eventNames, disassemblyFields)
            ]);
            montagensRaw = allEventMontagens;
            desmontagensRaw = linkedDesmontagens;
        } else {
            // 'movimentacao': qualquer montagem OU desmontagem no período
            const [activeMontagens, activeDesmontagens] = await Promise.all([
                db.all(`SELECT event_name, event_id, created_at FROM assemblies ${dateFilter}`, params),
                db.all(`SELECT event_name, event_id, created_at FROM disassemblies ${dateFilter}`, params)
            ]);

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
        }

        // Excluir cancelados, parciais e previsões não montadas ('aguardando')
        montagensRaw = montagensRaw.filter(m => m.status !== 'cancelado' && m.status !== 'parcial' && m.status !== 'aguardando');
        desmontagensRaw = desmontagensRaw.filter(d => d.status !== 'cancelado' && d.status !== 'parcial');

        // Deduplicar por ID do documento (NUNCA por event_id, para não descartar múltiplas montagens/desmontagens do mesmo evento)
        montagensRaw = Array.from(new Map(montagensRaw.map((m, idx) => [m.id || `m_${idx}`, m])).values());
        desmontagensRaw = Array.from(new Map(desmontagensRaw.map((d, idx) => [d.id || `d_${idx}`, d])).values());

        const activeEventIds = new Set();
        const activeEventNames = new Set();
        montagensRaw.forEach(m => { if (m.event_id) activeEventIds.add(m.event_id); else if (m.event_name) activeEventNames.add(m.event_name); });
        desmontagensRaw.forEach(d => { if (d.event_id) activeEventIds.add(d.event_id); else if (d.event_name) activeEventNames.add(d.event_name); });

        const getGroupKey = (record) => record.event_id || `name:${(record.event_name || 'Sem Nome').trim()}`;

        const montagensGrouped = {};
        for (const m of montagensRaw) {
            const key = getGroupKey(m);
            const name = m.event_name ? String(m.event_name).trim() : 'Sem Nome';
            if (!montagensGrouped[key]) {
                montagensGrouped[key] = {
                    event_name: name,
                    event_id: m.event_id || null,
                    total_montado: 0,
                    client_name: m.client_name || null,
                    last_updated: m.created_at,
                    assembly_date: m.created_at,
                    manager_ids: []
                };
            }
            // Respeitar m.total_value como fonte da verdade (Soberania do Valor Manual)
            let valMontado = parseFloat(m.total_value);
            if (!(valMontado > 0)) {
                try {
                    const bd = m.box_data ? (typeof m.box_data === 'string' ? JSON.parse(m.box_data) : m.box_data) : [];
                    if (Array.isArray(bd) && bd.length > 0) {
                        valMontado = bd.reduce((acc, b) => acc + (parseFloat(b.subtotal) || 0), 0);
                    }
                } catch (e) { valMontado = 0; }
            }
            montagensGrouped[key].total_montado += (valMontado || 0);
            if (m.client_name && !montagensGrouped[key].client_name) montagensGrouped[key].client_name = m.client_name;

            let mIdsRaw = m.manager_ids;
            let mEventDate = null;
            if (m.event_parameters) {
                try {
                    const p = typeof m.event_parameters === 'string' ? JSON.parse(m.event_parameters) : m.event_parameters;
                    if (!mIdsRaw && p && p.manager_ids) mIdsRaw = JSON.stringify(p.manager_ids);
                    if (p && p.event_date) mEventDate = p.event_date;
                } catch (e) {}
            }
            if (mIdsRaw) {
                try {
                    const parsedIds = typeof mIdsRaw === 'string' ? JSON.parse(mIdsRaw) : mIdsRaw;
                    if (Array.isArray(parsedIds)) {
                        const existingSet = new Set(montagensGrouped[key].manager_ids);
                        parsedIds.forEach(id => { if (id) existingSet.add(String(id)); });
                        montagensGrouped[key].manager_ids = Array.from(existingSet);
                    }
                } catch (e) {}
            }

            let effectiveDate = m.created_at;
            if (mEventDate) {
                const parts = String(mEventDate).trim().split('-');
                if (parts.length === 3) {
                    effectiveDate = new Date(Date.UTC(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 15, 0, 0)).toISOString();
                }
            }

            if (effectiveDate && (!montagensGrouped[key].last_updated || new Date(effectiveDate) > new Date(montagensGrouped[key].last_updated))) {
                montagensGrouped[key].last_updated = effectiveDate;
            }
            if (m.created_at && (!montagensGrouped[key].assembly_date || new Date(m.created_at) > new Date(montagensGrouped[key].assembly_date))) {
                montagensGrouped[key].assembly_date = m.created_at;
            }
        }

        const desmontagensGrouped = {};
        const justificativasMap = {};
        for (const d of desmontagensRaw) {
            const key = getGroupKey(d);
            const name = d.event_name ? String(d.event_name).trim() : 'Sem Nome';
            if (!desmontagensGrouped[key]) {
                desmontagensGrouped[key] = {
                    event_name: name,
                    event_id: d.event_id || null,
                    total_desmontado: 0,
                    is_finalized: false,
                    last_updated: d.created_at,
                    manager_ids: []
                };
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
                const justTrimmed = d.justification.trim();
                if (!justificativasMap[key].includes(justTrimmed)) {
                    justificativasMap[key].push(justTrimmed);
                }
            }
            if (d.manager_ids) {
                try {
                    const parsedIds = typeof d.manager_ids === 'string' ? JSON.parse(d.manager_ids) : d.manager_ids;
                    if (Array.isArray(parsedIds)) {
                        const existingSet = new Set(desmontagensGrouped[key].manager_ids);
                        parsedIds.forEach(id => { if (id) existingSet.add(String(id)); });
                        desmontagensGrouped[key].manager_ids = Array.from(existingSet);
                    }
                } catch (e) {}
            }
        }

        // Obter observações e mapa de nomes de gerentes em paralelo
        const eventIds = Array.from(activeEventIds).filter(Boolean);
        const eventNames = Array.from(activeEventNames).filter(Boolean);

        const [observacoesRaw, managersData] = await Promise.all([
            fetchInChunks('fluxo_observations', eventIds, eventNames, 'id, event_name, event_id, observation'),
            db.getCachedData('managers_lookup', 5 * 60 * 1000, async () => {
                const managersDb = await db.all('SELECT id, name FROM managers');
                const map = {};
                managersDb.forEach(mgr => { map[String(mgr.id)] = mgr.name; });
                return { map };
            }).catch(() => ({ map: {} }))
        ]);

        const managerMap = (managersData && managersData.map) ? managersData.map : {};

        const observacaoMap = {};
        observacoesRaw.forEach(obs => {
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
                total_montado: Math.round((m.total_montado || 0) * 100) / 100,
                total_desmontado: 0,
                is_finalized: false,
                last_updated: m.last_updated || new Date().toISOString(),
                assembly_date: m.assembly_date || m.last_updated || null,
                disassembly_date: null,
                observacao: obsVal,
                justificativas: justificativasMap[key] ? [...justificativasMap[key]] : [],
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
                    client_name: null,
                    total_montado: 0,
                    total_desmontado: Math.round((d.total_desmontado || 0) * 100) / 100,
                    is_finalized: d.is_finalized,
                    last_updated: d.last_updated || new Date().toISOString(),
                    assembly_date: null,
                    disassembly_date: d.last_updated || null,
                    observacao: obsVal,
                    justificativas: justificativasMap[key] ? [...justificativasMap[key]] : [],
                    manager_ids: d.manager_ids || []
                };
            } else {
                fluxoMap[targetKey].total_desmontado = Math.round((fluxoMap[targetKey].total_desmontado + d.total_desmontado) * 100) / 100;
                fluxoMap[targetKey].is_finalized = fluxoMap[targetKey].is_finalized || d.is_finalized;
                fluxoMap[targetKey].disassembly_date = d.last_updated || fluxoMap[targetKey].disassembly_date;
                if (key !== targetKey && justificativasMap[key]) {
                    justificativasMap[key].forEach(j => {
                        if (!fluxoMap[targetKey].justificativas.includes(j)) {
                            fluxoMap[targetKey].justificativas.push(j);
                        }
                    });
                }
                if (fluxoMap[targetKey].manager_ids.length === 0 && d.manager_ids && d.manager_ids.length > 0) {
                    fluxoMap[targetKey].manager_ids = d.manager_ids;
                }
            }
        }

        let results = Object.values(fluxoMap).map(item => {
            item.total_montado = Math.round((item.total_montado || 0) * 100) / 100;
            item.total_desmontado = Math.round((item.total_desmontado || 0) * 100) / 100;
            item.diferenca = Math.round((item.total_desmontado - item.total_montado) * 100) / 100;
            item.is_orphan_disassembly = item.total_montado === 0 && item.total_desmontado > 0;
            item.manager_names = (item.manager_ids || [])
                .map(id => managerMap[String(id)])
                .filter(Boolean)
                .join(', ');
            if (date_type === 'desmontagem' && item.disassembly_date) {
                item.last_updated = item.disassembly_date;
            }
            return item;
        });

        // Garantir unicidade de período nos modos determinísticos ('evento', 'desmontagem', 'montagem')
        if (dateFilter) {
            if (date_type === 'evento') {
                results = results.filter(item => inRange(toBrtDateStr(item.last_updated)));
            } else if (date_type === 'desmontagem') {
                results = results.filter(item => item.disassembly_date && inRange(toBrtDateStr(item.disassembly_date)));
            } else if (date_type === 'montagem') {
                results = results.filter(item => item.assembly_date && inRange(toBrtDateStr(item.assembly_date)));
            }
        }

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

        const cleanObs = typeof observation === 'string' ? observation.trim() : '';

        // Segregação estrita por SSID: buscar por event_id primeiro; só fazer fallback por event_name se ambos não tiverem event_id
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
                [cleanObs, event_id || null, req.user.id, existing.id]
            );
        } else if (cleanObs !== '') {
            await db.run(
                'INSERT INTO fluxo_observations (event_name, event_id, observation, created_by, created_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)',
                [event_name, event_id || null, cleanObs, req.user.id]
            );
        }

        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, 'update', 'fluxo_observation', event_id || event_name, JSON.stringify({ event_name, event_id: event_id || null, observation: cleanObs })]
        );

        res.json({ success: true, message: 'Observação salva com sucesso' });
    } catch (error) {
        console.error('Erro ao salvar observação:', error);
        res.status(500).json({ error: 'Erro ao salvar observação' });
    }
});

// TEMPORARY: Endpoint to find and optionally fix anomalies
router.post('/fix_anomalies', async (req, res) => {
    if (req.user.role !== 'master') return res.status(403).json({ error: 'Acesso negado' });

    try {
        const { apply_fix } = req.body;

        let montagensRaw = await db.all('SELECT * FROM assemblies');
        let desmontagensRaw = await db.all('SELECT * FROM disassemblies');

        montagensRaw = montagensRaw.filter(m => m.status !== 'cancelado' && m.status !== 'parcial' && m.status !== 'aguardando');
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
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

module.exports = router;
