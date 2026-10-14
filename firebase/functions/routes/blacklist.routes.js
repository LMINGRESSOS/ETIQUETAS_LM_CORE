const express = require('express');
const router = express.Router();
const db = require('../database');
const authService = require('../auth');

// === DEBUG ENDPOINTS (sem auth) ===

// Proteção: endpoints de debug não podem ficar públicos (expunham dados e permitiam deleção sem login)
const debugAuth = authService.authMiddleware.bind(authService);

router.get('/debug-managers', debugAuth, async (req, res) => {
    try {
        const managers = await db.all('SELECT * FROM managers WHERE status = ?', ['active']);
        managers.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        res.json(managers || []);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.get('/debug-stats', debugAuth, async (req, res) => {
    try {
        const [managers, breakages, assemblies, disassemblies] = await Promise.all([
            db.all('SELECT id, name, status FROM managers'),
            db.all('SELECT id, manager_id, breakage_value FROM manager_breakages LIMIT 500'),
            db.all('SELECT id, event_name, event_id, manager_ids, total_value, loose_change, created_at FROM assemblies ORDER BY created_at DESC LIMIT 200'),
            db.all('SELECT id, event_name, event_id, manager_ids, total_value, loose_change, created_at FROM disassemblies ORDER BY created_at DESC LIMIT 200')
        ]);

        const statsMap = {};
        managers.forEach(m => {
            statsMap[String(m.id)] = {
                manager_id: m.id,
                manager_name: m.name,
                status: m.status,
                linked_trocos: 0,
                breakages_count: 0,
                total_breakage_value: 0
            };
        });

        // Count linked trocos
        const allTrocos = [...assemblies, ...disassemblies];
        for (const troco of allTrocos) {
            let managerIdsRaw = troco.manager_ids;
            
            // Fallback para assemblies onde manager_ids fica em event_parameters
            if (!managerIdsRaw && troco.event_parameters) {
                try {
                    const params = typeof troco.event_parameters === 'string' ? JSON.parse(troco.event_parameters) : troco.event_parameters;
                    if (params.manager_ids) managerIdsRaw = JSON.stringify(params.manager_ids);
                } catch(e) {}
            }
            
            if (!managerIdsRaw) continue;
            
            try {
                const ids = JSON.parse(managerIdsRaw);
                if (!Array.isArray(ids)) continue;
                for (const mid of ids) {
                    const stat = statsMap[String(mid)];
                    if (stat) stat.linked_trocos++;
                }
            } catch(e) { /* ignore */ }
        }

        breakages.forEach(b => {
            const stat = statsMap[String(b.manager_id)];
            if (stat) {
                stat.breakages_count++;
                stat.total_breakage_value += (b.breakage_value || 0);
            }
        });

        const statsArray = Object.values(statsMap).filter(s => s.breakages_count > 0 || s.linked_trocos > 0);
        statsArray.sort((a, b) => b.total_breakage_value - a.total_breakage_value);
        
        res.json(statsArray);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.get('/debug-breakages', debugAuth, async (req, res) => {
    try {
        const [breakages, disassemblies, assemblies] = await Promise.all([
            db.all('SELECT id, manager_id, breakage_value, event_name, event_id FROM manager_breakages LIMIT 500'),
            db.all('SELECT id, event_name, event_id, manager_ids, total_value, loose_change, created_at FROM disassemblies ORDER BY created_at DESC LIMIT 200'),
            db.all('SELECT id, event_name, event_id, manager_ids, total_value, loose_change, created_at FROM assemblies ORDER BY created_at DESC LIMIT 200')
        ]);
        const disWithManagers = disassemblies.filter(d => d.manager_ids && d.manager_ids !== '[]').map(d => ({
            id: d.id,
            event_name: d.event_name,
            event_id: d.event_id,
            manager_ids: d.manager_ids,
            total_value: d.total_value,
            loose_change: d.loose_change,
            created_at: d.created_at
        }));
        const asmSummary = assemblies.map(a => ({
            id: a.id,
            event_name: a.event_name,
            event_id: a.event_id,
            manager_ids: a.manager_ids,
            total_value: a.total_value,
            loose_change: a.loose_change,
            created_at: a.created_at
        }));
        res.json({ breakages, disassemblies_with_managers: disWithManagers, assemblies: asmSummary });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.get('/force-delete-duplicates', debugAuth, async (req, res) => {
    try {
        const firestore = db.db;
        const snapshot = await firestore.collection('managers').get();
        const docs = snapshot.docs;
        
        // Group by name
        const groups = {};
        docs.forEach(doc => {
            const data = doc.data();
            const name = (data.name || '').trim().toUpperCase();
            if (!groups[name]) groups[name] = [];
            groups[name].push({ ref: doc.ref, id: data._numericId || doc.id, data });
        });

        const logs = [];
        const batch = firestore.batch();
        let deletedCount = 0;

        for (const [name, group] of Object.entries(groups)) {
            if (group.length > 1) {
                // Keep the one that is active, or the oldest one
                group.sort((a, b) => {
                    const statusA = a.data.status;
                    const statusB = b.data.status;
                    if (statusA === 'active' && statusB !== 'active') return -1;
                    if (statusA !== 'active' && statusB === 'active') return 1;
                    return parseInt(a.id || 0) - parseInt(b.id || 0);
                });
                
                const primary = group[0];
                const duplicates = group.slice(1);

                for (const dup of duplicates) {
                    logs.push(`DELETING duplicate doc ${dup.ref.id} (numericId: ${dup.id}) for ${name}, keeping ${primary.ref.id}`);
                    batch.delete(dup.ref);
                    deletedCount++;
                }
            }
        }

        if (deletedCount > 0) {
            await batch.commit();
            logs.push(`Committed ${deletedCount} deletes.`);
        } else {
            logs.push('No duplicates found.');
        }

        res.json({ success: true, deletedCount, logs });
    } catch (e) {
        res.status(500).json({ error: e.message, stack: e.stack });
    }
});

// === AUTH MIDDLEWARE (tudo abaixo requer login) ===
router.use(authService.authMiddleware.bind(authService));

// Listar todos os gerentes ativos
router.get('/managers', async (req, res) => {
    try {
        const managers = await db.all('SELECT * FROM managers WHERE status = ?', ['active']);
        managers.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        res.json(managers);
    } catch (error) {
        console.error('Erro ao buscar gerentes:', error);
        res.status(500).json({ error: 'Erro ao buscar gerentes' });
    }
});

// Cadastrar novo gerente (com verificação de nome similar)
router.post('/managers', async (req, res) => {
    const { name, force } = req.body;
    if (!name || !name.trim()) {
        return res.status(400).json({ error: 'Nome é obrigatório' });
    }

    const trimmedName = name.trim().toUpperCase();

    try {
        // Check for exact duplicate
        const allManagers = await db.all('SELECT * FROM managers');
        const exactMatch = allManagers.find(m => (m.name || '').toUpperCase() === trimmedName);
        if (exactMatch) {
            if (exactMatch.status === 'inactive') {
                // Reactivate
                await db.run("UPDATE managers SET status = 'active' WHERE id = ?", [exactMatch.id]);
                await db.invalidateCache('blacklist_stats_data');
                return res.json({ ...exactMatch, status: 'active', reactivated: true });
            }
            return res.status(409).json({ error: 'Gerente já cadastrado com este nome.' });
        }

        // Check for similar names (unless force=true)
        if (!force) {
            const similarManagers = allManagers.filter(m => {
                const mName = (m.name || '').toUpperCase();
                // Check if one name contains the other, or Levenshtein-like similarity
                if (mName.includes(trimmedName) || trimmedName.includes(mName)) return true;
                // Check first name match
                const firstName1 = trimmedName.split(' ')[0];
                const firstName2 = mName.split(' ')[0];
                if (firstName1.length > 2 && firstName1 === firstName2) return true;
                return false;
            }).filter(m => m.status === 'active');

            if (similarManagers.length > 0) {
                return res.status(409).json({ 
                    error: 'similar',
                    message: `Nome similar encontrado: ${similarManagers.map(m => m.name).join(', ')}. Deseja adicionar mesmo assim?`,
                    similar: similarManagers.map(m => ({ id: m.id, name: m.name }))
                });
            }
        }

        const result = await db.run(
            "INSERT INTO managers (name, status, created_at) VALUES (?, 'active', CURRENT_TIMESTAMP)",
            [trimmedName]
        );
        await db.invalidateCache('blacklist_stats_data');
        res.json({ id: result.id, name: trimmedName, status: 'active' });
    } catch (error) {
        console.error('Erro ao salvar gerente:', error);
        res.status(500).json({ error: 'Erro ao salvar gerente' });
    }
});

// Atualizar nome do gerente
router.put('/managers/:id', async (req, res) => {
    const { id } = req.params;
    const { name } = req.body;
    if (!name || !name.trim()) {
        return res.status(400).json({ error: 'Nome é obrigatório' });
    }
    try {
        const trimmedName = name.trim().toUpperCase();
        await db.run('UPDATE managers SET name = ? WHERE id = ?', [trimmedName, id]);
        await db.invalidateCache('blacklist_stats_data');
        res.json({ id, name: trimmedName, success: true });
    } catch (error) {
        console.error('Erro ao atualizar gerente:', error);
        res.status(500).json({ error: 'Erro ao atualizar gerente' });
    }
});

// Remover um gerente (hard delete)
router.delete('/managers/:id', async (req, res) => {
    const { id } = req.params;
    try {
        await db.run("DELETE FROM managers WHERE id = ?", [id]);
        await db.invalidateCache('blacklist_stats_data');
        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao remover gerente:', error);
        res.status(500).json({ error: 'Erro ao remover gerente' });
    }
});

// Obter dados da Black List agregados com detalhes por evento
router.get('/stats', async (req, res) => {
    try {
        // Cache persistente no Firestore (15 min TTL) — evita 4 full-scans por chamada
        const STATS_CACHE_TTL = 15 * 60 * 1000; // 15 minutos
        const cachedData = await db.getCachedData('blacklist_stats_data', STATS_CACHE_TTL, async () => {
            const [managers, breakages, assembliesRaw, disassembliesRaw] = await Promise.all([
                db.all('SELECT id, name, status FROM managers WHERE status = ?', ['active']),
                db.all('SELECT id, manager_id, breakage_value FROM manager_breakages'),
                db.all('SELECT id, event_id, event_name, total_value, loose_change, manager_ids, event_parameters, created_at FROM assemblies'),
                db.all('SELECT id, event_id, event_name, total_value, loose_change, manager_ids, breakage_value, within_tolerance, created_at FROM disassemblies')
            ]);
            return { managers, breakages, assemblies: assembliesRaw, disassemblies: disassembliesRaw };
        });

        const { managers, breakages, assemblies, disassemblies } = cachedData;

        // Build event lookup by event_id
        const assemblyByEvent = {};
        assemblies.forEach(a => {
            const eid = a.event_id || a.event_name;
            if (!assemblyByEvent[eid]) assemblyByEvent[eid] = [];
            assemblyByEvent[eid].push(a);
        });

        const statsMap = {};
        managers.forEach(m => {
            statsMap[String(m.id)] = {
                manager_id: m.id,
                manager_name: m.name,
                linked_trocos: 0,
                breakages_count: 0,
                total_breakage_value: 0,
                net_difference: 0,
                tolerated_breakages_count: 0,
                total_tolerated_value: 0,
                replacement_count: 0,
                total_replacement_value: 0,
                events: []
            };
        });

        // Track which events each manager already has (by event_id or disassembly_id)
        const managerEventKeys = {}; // { managerId: Set of eventKeys }

        // Process disassemblies (main source of event data)
        for (const d of disassemblies) {
            if (!d.manager_ids) continue;
            let mIds;
            try { mIds = JSON.parse(d.manager_ids); } catch(e) { continue; }
            if (!Array.isArray(mIds) || mIds.length === 0) continue;

            // Find matching assembly for this event using event_id
            const eventId = d.event_id || d.event_name;
            const matchingAssemblies = assemblyByEvent[eventId] || [];
            // total_value already includes loose_change when saved, so don't add it again
            const assemblyTotal = matchingAssemblies.reduce((sum, a) => sum + (a.total_value || 0), 0);
            const desmontadoTotal = (d.total_value || 0);

            // Quebra = total enviado - total desmontado (positivo = perda)
            // Use o breakage_value salvo no banco se existir, senao calcula
            const calculatedBreakage = assemblyTotal > 0 ? Math.max(0, assemblyTotal - desmontadoTotal) : 0;
            const breakageValue = d.breakage_value != null ? parseFloat(d.breakage_value) : calculatedBreakage;
            
            // Usar dados persistidos de tolerância quando disponíveis
            const isWithinTolerance = d.within_tolerance != null ? (d.within_tolerance == 1) : (breakageValue > 0 && assemblyTotal > 0 && breakageValue <= assemblyTotal * 0.0025);

            for (const mid of mIds) {
                const key = String(mid);
                const stat = statsMap[key];
                if (!stat) continue;

                // Dedup: skip if already processed this event for this manager
                if (!managerEventKeys[key]) managerEventKeys[key] = new Set();
                const eventKey = `dis_${d.id}_${eventId}`;
                if (managerEventKeys[key].has(eventKey)) continue;
                managerEventKeys[key].add(eventKey);

                stat.linked_trocos++;

                if (breakageValue > 0) {
                    if (isWithinTolerance) {
                        stat.tolerated_breakages_count++;
                        stat.total_tolerated_value += breakageValue;
                    } else {
                        stat.breakages_count++;
                        stat.total_breakage_value += breakageValue;
                    }
                }

                const differenceValue = desmontadoTotal - assemblyTotal;
                stat.net_difference += differenceValue;

                stat.events.push({
                    event_id: eventId,
                    event_name: d.event_name || 'Sem nome',
                    total_enviado: assemblyTotal,
                    total_desmontado: desmontadoTotal,
                    breakage_value: breakageValue,
                    difference_value: differenceValue,
                    within_tolerance: isWithinTolerance,
                    date: d.created_at
                });
            }
        }

        // Also count assemblies that have manager_ids but no matching disassembly
        for (const a of assemblies) {
            let managerIdsRaw = a.manager_ids;
            if (!managerIdsRaw && a.event_parameters) {
                try {
                    const params = typeof a.event_parameters === 'string' ? JSON.parse(a.event_parameters) : a.event_parameters;
                    if (params.manager_ids) managerIdsRaw = JSON.stringify(params.manager_ids);
                } catch(e) {}
            }
            if (!managerIdsRaw) continue;
            let mIds;
            try { mIds = JSON.parse(managerIdsRaw); } catch(e) { continue; }
            if (!Array.isArray(mIds) || mIds.length === 0) continue;

            const aEventId = a.event_id || a.event_name;

            for (const mid of mIds) {
                const key = String(mid);
                const stat = statsMap[key];
                if (!stat) continue;
                if (!managerEventKeys[key]) managerEventKeys[key] = new Set();
                
                // Skip if already counted this event from disassembly
                const alreadyCounted = stat.events.some(e => (e.event_id && e.event_id === aEventId) || e.event_name === a.event_name);
                if (alreadyCounted) continue;
                
                const eventKey = `asm_${a.id}_${aEventId}`;
                if (managerEventKeys[key].has(eventKey)) continue;
                managerEventKeys[key].add(eventKey);

                stat.linked_trocos++;
                const totalEnviado = (a.total_value || 0); // total_value já inclui loose_change
                const differenceValue = 0; // Pending events have no difference yet
                stat.net_difference += differenceValue;

                stat.events.push({
                    event_id: aEventId,
                    event_name: a.event_name || 'Sem nome',
                    total_enviado: totalEnviado,
                    total_desmontado: 0,
                    breakage_value: 0,
                    difference_value: differenceValue,
                    date: a.created_at
                });
            }
        }

        // Sort events by date desc within each manager
        Object.values(statsMap).forEach(s => {
            s.events.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
        });

        // Sort managers
        const statsArray = Object.values(statsMap);
        statsArray.sort((a, b) => {
            if (a.net_difference !== b.net_difference) return a.net_difference - b.net_difference;
            if (b.linked_trocos !== a.linked_trocos) return b.linked_trocos - a.linked_trocos;
            return (a.manager_name || '').localeCompare(b.manager_name || '');
        });
        
        res.json(statsArray);
    } catch (error) {
        console.error('Erro ao buscar estatísticas da Black List:', error);
        res.status(500).json({ error: 'Erro ao buscar estatísticas' });
    }
});

module.exports = router;
