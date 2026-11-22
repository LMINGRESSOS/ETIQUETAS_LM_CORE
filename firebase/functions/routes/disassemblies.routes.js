const express = require('express');
const router = express.Router();
const authService = require('../auth');
const db = require('../database');

// Todas as rotas requerem autenticação
router.use(authService.authMiddleware.bind(authService));

// Executa fn para cada item em lotes paralelos (evita N+1 sequencial que pode estourar o timeout da função
// no meio do loop, deixando parte das etiquetas sem o status correto)
async function runInChunks(items, size, fn) {
    const arr = [...items];
    for (let i = 0; i < arr.length; i += size) {
        await Promise.all(arr.slice(i, i + size).map(fn));
    }
}


// Verificar se um evento já foi finalizado


router.get('/fix-tomate', authService.roleMiddleware(['master']), async (req, res) => {
    try {
        const rows = await db.all("SELECT id, event_name, total_value, is_total, created_at, event_id FROM disassemblies");
        const tomates = rows.filter(r => r.event_name && r.event_name.toUpperCase().includes('TOMATE AGRO'));
        const partials = tomates.filter(r => (r.is_total == 0 || r.is_total == false || r.is_total === '0'));
        
        let deleted = [];
        if (partials.length > 1) {
            // Keep the one WITH event_id or the newest one
            const toKeep = partials.find(p => p.event_id) || partials[partials.length - 1];
            const toDelete = partials.filter(p => String(p.id) !== String(toKeep.id));
            
            for (let d of toDelete) {
                await db.run("DELETE FROM disassemblies WHERE id = ?", [d.id]);
                deleted.push(d.id);
            }
        }
        res.json({ message: "Fix applied", total_partials: partials.length, deleted });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

router.get('/check-finalized', async (req, res) => {
    try {
        const { event_id, event_name } = req.query;
        if (!event_id && !event_name) return res.status(400).json({ error: 'event_id ou event_name é obrigatório' });
        
        let rows = [];
        if (event_id) {
            rows = await db.all(
                `SELECT id, event_id, is_total, justification FROM disassemblies WHERE event_id = ?`,
                [String(event_id).trim()]
            );
        } else if (event_name) {
            const byName = await db.all(
                `SELECT id, event_id, is_total, justification FROM disassemblies WHERE event_name = ?`,
                [event_name.trim()]
            );
            rows = byName.filter(r => !r.event_id);
        }

        const row = rows.find(r =>
            Number(r.is_total) === 1 ||
            (r.justification !== null && r.justification !== undefined && String(r.justification).trim() !== '')
        );
        
        res.json({ isFinalized: !!row });
    } catch (error) {
        console.error('Erro ao verificar evento finalizado:', error);
        res.status(500).json({ error: 'Erro ao verificar evento' });
    }
});

// Fechar automaticamente desmontagens parciais mais antigas que 14 dias
// DESATIVADO: com o adaptador SQL corrigido esta rota passaria a fechar EM MASSA parciais
// antigas e consumir etiquetas (antes nunca encontrava nada). Mantido desligado para
// preservar o banco até decisão explícita do responsável. Para ativar: AUTO_CLOSE_PARTIALS_ENABLED = true.
const AUTO_CLOSE_PARTIALS_ENABLED = false;
router.post('/auto-close-partials', async (req, res) => {
    if (!AUTO_CLOSE_PARTIALS_ENABLED) {
        return res.json({ success: true, closedCount: 0, disabled: true });
    }
    try {
        const fourteenDaysAgo = new Date();
        fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
        const limitDateStr = fourteenDaysAgo.toISOString();
        
        const partials = await db.all(
            `SELECT id, event_name, event_id FROM disassemblies 
             WHERE (is_total = 0 OR is_total IS NULL) 
             AND (justification IS NULL OR justification = '') 
             AND date(created_at) < date(?)`,
            [limitDateStr]
        );

        if (!partials || partials.length === 0) {
            return res.json({ closedCount: 0 });
        }

        let closedCount = 0;
        for (const p of partials) {
            await db.run(
                `UPDATE disassemblies SET is_total = 1, justification = ? WHERE id = ?`,
                ['Automático: Mais de 14 dias em parcial', p.id]
            );

            await db.run(
                'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                [req.user.id, 'auto_close', 'disassembly', p.id, JSON.stringify({ action: 'auto_closed', event_name: p.event_name, reason: 'Prazo excedido' })]
            );

            try {
                const event_name = p.event_name;
                const event_id = p.event_id;
                const assemblies = event_id 
                    ? await db.all('SELECT scanned_labels FROM assemblies WHERE event_id = ?', [event_id])
                    : await db.all('SELECT scanned_labels FROM assemblies WHERE event_name = ?', [event_name]);
                const allAssembledIds = new Set();
                for (const a of assemblies) {
                    try {
                        const labels = JSON.parse(a.scanned_labels);
                        labels.forEach(l => { allAssembledIds.add(Number(typeof l === 'object' && l !== null ? l.id : l)); });
                    } catch(e) {}
                }

                const disassemblies = event_id
                    ? await db.all('SELECT scanned_labels FROM disassemblies WHERE event_id = ?', [event_id])
                    : await db.all('SELECT scanned_labels FROM disassemblies WHERE event_name = ?', [event_name]);
                const disassembledIds = new Set();
                for (const d of disassemblies) {
                    try {
                        const labels = JSON.parse(d.scanned_labels);
                        labels.forEach(l => { disassembledIds.add(Number(typeof l === 'object' && l !== null ? l.id : l)); });
                    } catch(e) {}
                }

                for (const assembledId of allAssembledIds) {
                    if (!disassembledIds.has(assembledId)) {
                        await db.run('UPDATE labels SET status = ? WHERE id = ?', ['consumida', assembledId]);
                        await db.run(
                            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                            [req.user.id, 'consume', 'label', assembledId, JSON.stringify({ reason: 'Encerrado por tempo limite (14 dias) na desmontagem', event_name })]
                        );
                    }
                }
            } catch (statusError) {
                console.error('Erro ao atualizar status das etiquetas no auto-close:', statusError);
            }

            closedCount++;
        }

        res.json({ closedCount, closedEvents: partials.map(p => p.event_name) });
    } catch (error) {
        console.error('Erro no auto-close de desmontagens:', error);
        res.status(500).json({ error: 'Erro ao auto-fechar desmontagens', details: error.message });
    }
});

// Salvar uma desmontagem
router.post('/', async (req, res) => {
    try {
        const { event_id, event_name, total_value, loose_change, justification, is_total, manager_ids, breakage_value, within_tolerance, is_team_payment, is_negative_closing } = req.body;
        let { scanned_labels } = req.body;

        if (typeof scanned_labels === 'string') {
            try { scanned_labels = JSON.parse(scanned_labels); } catch (e) { scanned_labels = null; }
        }

        if (!event_name || total_value === undefined || !Array.isArray(scanned_labels)) {
            return res.status(400).json({ error: 'event_name, total_value e scanned_labels (array) são obrigatórios' });
        }

        const scannedLabelsJson = JSON.stringify(scanned_labels);
        const looseChangeVal = parseFloat(loose_change) || 0;
        const managerIdsJson = manager_ids && manager_ids.length > 0 ? JSON.stringify(manager_ids) : null;

        // Buscar registro existente preferencialmente por event_id (UUID);
        // fallback por event_name APENAS quando ambos não possuem event_id
        let existingRecord = null;
        if (event_id) {
            existingRecord = await db.get(
                `SELECT id, event_id, total_value, loose_change, scanned_labels, is_total, manager_ids, justification, is_team_payment, is_negative_closing FROM disassemblies WHERE event_id = ? LIMIT 1`,
                [event_id]
            );
        } else {
            const candidates = await db.all(
                `SELECT id, event_id, total_value, loose_change, scanned_labels, is_total, manager_ids, justification, is_team_payment, is_negative_closing FROM disassemblies WHERE event_name = ?`,
                [event_name]
            );
            existingRecord = candidates.find(c => !c.event_id && Number(c.is_total) !== 1) || null;
        }

        let disassemblyId;

        if (existingRecord) {
            let existingLabels = [];
            try {
                existingLabels = JSON.parse(existingRecord.scanned_labels) || [];
            } catch(e) {}
            if (!Array.isArray(existingLabels)) existingLabels = [];
            
            // Deduplicar etiquetas por ID ao mesclar desmontagens parciais
            const seenIds = new Set(existingLabels.map(l => String(typeof l === 'object' && l !== null ? l.id : l)));
            const newUniqueLabels = scanned_labels.filter(l => {
                const lid = String(typeof l === 'object' && l !== null ? l.id : l);
                if (seenIds.has(lid)) return false;
                seenIds.add(lid);
                return true;
            });
            const mergedLabels = [...existingLabels, ...newUniqueLabels];
            const mergedLabelsJson = JSON.stringify(mergedLabels);
            
            const newTotalValue = (parseFloat(existingRecord.total_value) || 0) + parseFloat(total_value);
            const newLooseChange = (parseFloat(existingRecord.loose_change) || 0) + looseChangeVal;
            const newIsTotal = is_total ? 1 : (existingRecord.is_total || 0);
            const newManagerIdsJson = managerIdsJson || existingRecord.manager_ids || null;
            const newJustification = justification !== undefined ? justification : (existingRecord.justification || null);
            const newTeamPayment = is_total
                ? (is_team_payment ? 1 : 0)
                : (existingRecord.is_team_payment ? 1 : 0);
            const newNegClosing = is_total
                ? (!is_team_payment && is_negative_closing ? 1 : 0)
                : (existingRecord.is_negative_closing ? 1 : 0);
            
            await db.run(
                `UPDATE disassemblies SET event_id = COALESCE(?, event_id), total_value = ?, loose_change = ?, scanned_labels = ?, justification = ?, is_total = ?, manager_ids = ?, breakage_value = COALESCE(?, breakage_value), within_tolerance = COALESCE(?, within_tolerance), is_team_payment = ?, is_negative_closing = ?, created_at = CURRENT_TIMESTAMP, created_by = ? WHERE id = ?`,
                [event_id || null, newTotalValue, newLooseChange, mergedLabelsJson, newJustification, newIsTotal, newManagerIdsJson, breakage_value != null ? breakage_value : null, within_tolerance != null ? (within_tolerance ? 1 : 0) : null, newTeamPayment, newNegClosing, req.user.id, existingRecord.id]
            );
            
            disassemblyId = existingRecord.id;
            
            await db.run(
                'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                [req.user.id, 'update', 'disassembly', disassemblyId, JSON.stringify({ event_name, added_total_value: total_value, added_label_count: newUniqueLabels.length })]
            );
        } else {
            const insTeamPayment = is_total && is_team_payment ? 1 : 0;
            const insNegClosing = is_total && !is_team_payment && is_negative_closing ? 1 : 0;
            const result = await db.run(
                `INSERT INTO disassemblies (event_id, event_name, total_value, loose_change, scanned_labels, justification, is_total, manager_ids, breakage_value, within_tolerance, is_team_payment, is_negative_closing, created_at, created_by)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)`,
                [event_id || null, event_name, parseFloat(total_value), looseChangeVal, scannedLabelsJson, justification || null, is_total ? 1 : 0, managerIdsJson, breakage_value != null ? breakage_value : null, within_tolerance != null ? (within_tolerance ? 1 : 0) : null, insTeamPayment, insNegClosing, req.user.id]
            );

            disassemblyId = result.id || result.lastID;

            await db.run(
                'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                [req.user.id, 'create', 'disassembly', disassemblyId, JSON.stringify({ event_name, total_value, label_count: scanned_labels.length })]
            );
        }

        // --- Lógica de Ciclo de Vida (Status da Etiqueta) ---
        try {
            const disassembledIds = new Set(scanned_labels.map(l => Number(typeof l === 'object' && l !== null ? l.id : l)).filter(Boolean));
            
            // 1. O que foi efetivamente desmontado agora ganha status 'em reutilizacao' e limpa vínculo com o evento
            await runInChunks(disassembledIds, 15, async (labelId) => {
                await db.run(
                    'UPDATE labels SET status = ?, event_id = NULL, event_name = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
                    ['em reutilizacao', labelId]
                );
            });
            
            if (is_total) {
                const assemblies = event_id
                    ? await db.all('SELECT event_id, scanned_labels FROM assemblies WHERE event_id = ?', [event_id])
                    : (await db.all('SELECT event_id, scanned_labels FROM assemblies WHERE event_name = ?', [event_name])).filter(a => !a.event_id);
                const allAssembledIds = new Set();
                for (const a of assemblies) {
                    try {
                        const labels = JSON.parse(a.scanned_labels);
                        if (Array.isArray(labels)) {
                            labels.forEach(l => {
                                allAssembledIds.add(Number(typeof l === 'object' && l !== null ? l.id : l));
                            });
                        }
                    } catch(e) {}
                }

                const disassemblies = event_id
                    ? await db.all('SELECT event_id, scanned_labels FROM disassemblies WHERE event_id = ?', [event_id])
                    : (await db.all('SELECT event_id, scanned_labels FROM disassemblies WHERE event_name = ?', [event_name])).filter(d => !d.event_id);
                for (const d of disassemblies) {
                    try {
                        const labels = JSON.parse(d.scanned_labels);
                        if (Array.isArray(labels)) {
                            labels.forEach(l => {
                                disassembledIds.add(Number(typeof l === 'object' && l !== null ? l.id : l));
                            });
                        }
                    } catch(e) {}
                }

                const toConsume = [...allAssembledIds].filter(assembledId => assembledId && !disassembledIds.has(assembledId));
                await runInChunks(toConsume, 15, async (assembledId) => {
                    const upd = await db.run(
                        "UPDATE labels SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'montada'",
                        ['consumida', assembledId]
                    );
                    if (upd && upd.changes > 0) {
                        await db.run(
                            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                            [req.user.id, 'consume', 'label', assembledId, JSON.stringify({ reason: 'Encerrado na desmontagem sem retorno', event_name })]
                        );
                    }
                });
            }
        } catch (statusError) {
            console.error('Erro ao atualizar status das etiquetas (não fatal):', statusError);
        }
        // ---------------------------------------------------

        res.status(201).json({ success: true, disassemblyId });
    } catch (error) {
        console.error('Erro ao salvar desmontagem:', error);
        res.status(500).json({ error: 'Erro ao salvar desmontagem', details: error.message });
    }
});

// Listar desmontagens (histórico)
router.get('/', async (req, res) => {
    try {
        let sql = `
            SELECT d.*, u.username as created_by_username
            FROM disassemblies d
            LEFT JOIN users u ON d.created_by = u.id
        `;
        const params = [];
        const conditions = [];

        if (req.query.event_id) {
            conditions.push(`d.event_id = ?`);
            params.push(String(req.query.event_id));
        } else if (req.query.event_name) {
            conditions.push(`LOWER(d.event_name) = ?`);
            params.push(String(req.query.event_name).toLowerCase());
        }

        if (req.query.date_type === 'montagem' && req.query.start_date && req.query.end_date) {
            const assemblies = await db.all(`SELECT event_name, event_id FROM assemblies WHERE date(created_at) >= ? AND date(created_at) <= ?`, [req.query.start_date, req.query.end_date]);
            const eventIds = assemblies.map(a => a.event_id).filter(Boolean);
            const eventNames = assemblies.filter(a => !a.event_id).map(a => a.event_name).filter(Boolean);
            const orClauses = [];
            if (eventIds.length > 0) {
                const placeholders = eventIds.map(() => '?').join(',');
                orClauses.push(`d.event_id IN (${placeholders})`);
                params.push(...eventIds);
            }
            if (eventNames.length > 0) {
                const placeholders = eventNames.map(() => '?').join(',');
                orClauses.push(`d.event_name IN (${placeholders})`);
                params.push(...eventNames);
            }
            if (orClauses.length > 0) {
                conditions.push(`(${orClauses.join(' OR ')})`);
            } else {
                conditions.push(`1 = 0`);
            }
        } else {
            if (req.query.start_date) {
                conditions.push(`date(d.created_at) >= ?`);
                params.push(req.query.start_date);
            }
            if (req.query.end_date) {
                conditions.push(`date(d.created_at) <= ?`);
                params.push(req.query.end_date);
            }
        }

        if (conditions.length > 0) {
            sql += ` WHERE ` + conditions.join(' AND ');
        }

        sql += ` ORDER BY d.created_at DESC`;
        
        if (!req.query.id && !req.query.event_id) {
            sql += ' LIMIT 500';
        }

        const disassemblies = await db.all(sql, params);

        // Buscar informações básicas APENAS das etiquetas usadas para enriquecer o histórico
        const labelIds = new Set();
        disassemblies.forEach(d => {
            if (d.scanned_labels) {
                try {
                    const parsed = JSON.parse(d.scanned_labels);
                    parsed.forEach(lbl => {
                        const id = typeof lbl === 'object' && lbl !== null ? lbl.id : lbl;
                        if (id && String(id).trim() !== '') {
                            labelIds.add(id);
                        }
                    });
                } catch(e) {}
            }
        });

        const labelMap = {};
        const idArray = Array.from(labelIds);
        
        // Buscar as etiquetas em lotes usando a clausula IN para eliminar N+1 query
        // Buscar as etiquetas em lotes de 30 (limite nativo do Firestore IN)
        const chunkSize = 30;
        for (let i = 0; i < idArray.length; i += chunkSize) {
            const chunk = idArray.slice(i, i + chunkSize);
            const placeholders = chunk.map(() => '?').join(',');
            const fetchedLabels = await db.all(`SELECT id, code, note_type, status FROM labels WHERE id IN (${placeholders})`, chunk);
            fetchedLabels.forEach(l => {
                if (l) labelMap[String(l.id)] = l;
            });
        }

        disassemblies.forEach(d => {
            if (d.scanned_labels) {
                try {
                    const parsed = JSON.parse(d.scanned_labels);
                    d.scanned_labels_data = parsed.map(lbl => {
                        const id = typeof lbl === 'object' && lbl !== null ? lbl.id : lbl;
                        const box = typeof lbl === 'object' && lbl !== null ? (lbl.box || 1) : 1;
                        const labelInfo = labelMap[String(id)] || {};
                        return {
                            id: id,
                            box: box,
                            code: labelInfo.code || '-',
                            note_type: labelInfo.note_type || 'Desconhecido',
                            status: labelInfo.status || 'desconhecido'
                        };
                    });
                } catch(e) {}
            }
        });
        // Fetch managers to attach names (com cache persistente igual a assemblies.routes.js)
        try {
            const cachedMgrs = await db.getCachedData('managers_lookup', 5 * 60 * 1000, async () => {
                const rows = await db.all('SELECT id, name FROM managers');
                return { list: rows };
            });
            const managersDb = cachedMgrs.list || [];
            const managerMap = {};
            managersDb.forEach(m => { managerMap[String(m.id)] = m.name; });

            for (let d of disassemblies) {
                let managerNames = [];
                let mIdsRaw = d.manager_ids;
                if (!mIdsRaw && d.event_parameters) {
                    try {
                        const params = typeof d.event_parameters === 'string' ? JSON.parse(d.event_parameters) : d.event_parameters;
                        if (params.manager_ids) mIdsRaw = JSON.stringify(params.manager_ids);
                    } catch(e) {}
                }
                if (mIdsRaw) {
                    try {
                        const ids = JSON.parse(mIdsRaw);
                        if (Array.isArray(ids)) {
                            managerNames = ids.map(id => managerMap[String(id)]).filter(n => n);
                        }
                    } catch(e) {}
                }
                if (managerNames.length > 0) {
                    d.manager_names = managerNames.join(', ');
                }
            }
        } catch (e) {
            console.error('Erro ao buscar gerentes para histórico:', e);
        }

        res.json(disassemblies);
    } catch (error) {
        console.error('Erro ao listar desmontagens:', error);
        res.status(500).json({ error: 'Erro ao listar desmontagens' });
    }
});

// Deletar uma desmontagem
router.delete('/:id', async (req, res) => {
    try {
        const id = req.params.id;
        const disassembly = await db.get('SELECT id, event_id, event_name, scanned_labels, is_total, created_by FROM disassemblies WHERE id = ?', [id]);
        if (!disassembly) {
            return res.status(404).json({ error: 'Desmontagem não encontrada.' });
        }

        // --- Autorização ---
        if (req.user.role !== 'master') {
            if (disassembly.created_by !== req.user.id) {
                return res.status(403).json({ error: 'Você não tem permissão para excluir esta desmontagem.' });
            }
        }

        // Registrar log de auditoria ANTES de deletar
        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, 'delete', 'disassembly', id, JSON.stringify({ action: 'deleted', event_name: disassembly.event_name })]
        );

        await db.run('DELETE FROM disassemblies WHERE id = ?', [id]);

        // Reverter status das etiquetas que pertenciam a esta desmontagem para 'montada'
        try {
            const revertIds = new Set();
            try {
                const parsed = JSON.parse(disassembly.scanned_labels || '[]');
                if (Array.isArray(parsed)) {
                    parsed.forEach(l => {
                        const lid = Number(typeof l === 'object' && l !== null ? l.id : l);
                        if (lid) revertIds.add(lid);
                    });
                }
            } catch (e) {}

            // Se a desmontagem deletada era total, também reverter etiquetas consumidas da montagem deste evento
            if (Number(disassembly.is_total) === 1) {
                const assemblies = disassembly.event_id
                    ? await db.all('SELECT event_id, scanned_labels FROM assemblies WHERE event_id = ?', [disassembly.event_id])
                    : (await db.all('SELECT event_id, scanned_labels FROM assemblies WHERE event_name = ?', [disassembly.event_name])).filter(a => !a.event_id);
                for (const a of assemblies) {
                    try {
                        const labels = JSON.parse(a.scanned_labels || '[]');
                        if (Array.isArray(labels)) {
                            labels.forEach(l => {
                                const lid = Number(typeof l === 'object' && l !== null ? l.id : l);
                                if (lid) revertIds.add(lid);
                            });
                        }
                    } catch (e) {}
                }
            }

            await runInChunks(revertIds, 15, async (labelId) => {
                await db.run(
                    "UPDATE labels SET status = 'montada', event_id = ?, event_name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status IN ('em reutilizacao', 'consumida')",
                    [disassembly.event_id || null, disassembly.event_name || null, labelId]
                );
            });
        } catch (revErr) {
            console.error('Erro ao reverter etiquetas após exclusão de desmontagem:', revErr);
        }

        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao deletar desmontagem:', error);
        res.status(500).json({ error: 'Erro ao deletar desmontagem' });
    }
});

// Forçar conclusão de uma desmontagem (Legado)
router.patch('/:id/complete', async (req, res) => {
    try {
        const id = req.params.id;
        
        await db.run(
            'UPDATE disassemblies SET is_total = 1 WHERE id = ?',
            [id]
        );

        // Atualizar status das etiquetas no Firestore se necessário
        const disassembly = await db.get('SELECT event_name, event_id, scanned_labels FROM disassemblies WHERE id = ?', [id]);
        if (disassembly && disassembly.event_name) {
            const event_name = disassembly.event_name;
            const event_id = disassembly.event_id;
            try {
                // Como foi concluída, o que não foi bipado vira consumida
                const assemblies = event_id
                    ? await db.all('SELECT event_id, scanned_labels FROM assemblies WHERE event_id = ?', [event_id])
                    : (await db.all('SELECT event_id, scanned_labels FROM assemblies WHERE event_name = ?', [event_name])).filter(a => !a.event_id);
                const allAssembledIds = new Set();
                for (const a of assemblies) {
                    try {
                        const labels = JSON.parse(a.scanned_labels);
                        if (Array.isArray(labels)) {
                            labels.forEach(l => { allAssembledIds.add(Number(typeof l === 'object' && l !== null ? l.id : l)); });
                        }
                    } catch(e) {}
                }

                const disassembliesList = event_id
                    ? await db.all('SELECT event_id, scanned_labels FROM disassemblies WHERE event_id = ?', [event_id])
                    : (await db.all('SELECT event_id, scanned_labels FROM disassemblies WHERE event_name = ?', [event_name])).filter(d => !d.event_id);
                const disassembledIds = new Set();
                for (const d of disassembliesList) {
                    try {
                        const labels = JSON.parse(d.scanned_labels);
                        if (Array.isArray(labels)) {
                            labels.forEach(l => { disassembledIds.add(Number(typeof l === 'object' && l !== null ? l.id : l)); });
                        }
                    } catch(e) {}
                }

                const toConsume = [...allAssembledIds].filter(assembledId => assembledId && !disassembledIds.has(assembledId));
                await runInChunks(toConsume, 15, async (assembledId) => {
                    const upd = await db.run(
                        "UPDATE labels SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'montada'",
                        ['consumida', assembledId]
                    );
                    if (upd && upd.changes > 0) {
                        await db.run(
                            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                            [req.user.id, 'consume', 'label', assembledId, JSON.stringify({ reason: 'Forçada conclusão na desmontagem sem retorno', event_name })]
                        );
                    }
                });
            } catch(e) {
                console.error('Erro ao marcar etiquetas como consumidas no force-complete:', e);
            }
        }

        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, 'update', 'disassembly', id, JSON.stringify({ action: 'force_complete' })]
        );

        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao forçar conclusão:', error);
        res.status(500).json({ error: 'Erro ao forçar conclusão' });
    }
});


// Editar uma desmontagem
router.put('/:id', async (req, res) => {
    try {
        const id = req.params.id;
        const { event_id, event_name, total_value, loose_change, justification, is_total, manager_ids, breakage_value, within_tolerance, is_team_payment, is_negative_closing } = req.body;
        let { scanned_labels } = req.body;

        if (typeof scanned_labels === 'string') {
            try { scanned_labels = JSON.parse(scanned_labels); } catch (e) { scanned_labels = null; }
        }

        if (!event_name || total_value === undefined || !Array.isArray(scanned_labels)) {
            return res.status(400).json({ error: 'event_name, total_value e scanned_labels (array) são obrigatórios' });
        }

        // Buscar registro existente (incluindo event_id!)
        const existingRecord = await db.get(`SELECT event_id, event_name, total_value, loose_change, scanned_labels FROM disassemblies WHERE id = ?`, [id]);
        if (!existingRecord) return res.status(404).json({ error: 'Desmontagem não encontrada' });

        const effectiveEventId = event_id || existingRecord.event_id || null;
        const mergedLabelsJson = JSON.stringify(scanned_labels);
        const newTotalValue = parseFloat(total_value);
        const looseChangeVal = parseFloat(loose_change) || 0;
        const newLooseChange = looseChangeVal;
        const managerIdsJson = manager_ids && manager_ids.length > 0 ? JSON.stringify(manager_ids) : null;

        const updTeamPayment = is_total && is_team_payment ? 1 : 0;
        const updNegClosing = is_total && !is_team_payment && is_negative_closing ? 1 : 0;

        await db.run(
            `UPDATE disassemblies 
             SET event_id = COALESCE(?, event_id), event_name = ?, total_value = ?, loose_change = ?, scanned_labels = ?, justification = ?, is_total = ?, manager_ids = ?, breakage_value = ?, within_tolerance = ?, is_team_payment = ?, is_negative_closing = ?, created_by = ? 
             WHERE id = ?`,
            [effectiveEventId, event_name, newTotalValue, newLooseChange, mergedLabelsJson, justification || null, is_total ? 1 : 0, managerIdsJson, breakage_value != null ? breakage_value : null, within_tolerance != null ? (within_tolerance ? 1 : 0) : null, updTeamPayment, updNegClosing, req.user.id, id]
        );

        // Registrar log de auditoria
        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, 'update', 'disassembly', id, JSON.stringify({ action: 'updated', event_name, total_value })]
        );

        // --- Lógica de Ciclo de Vida (Status da Etiqueta) ---
        try {
            const disassembledIds = new Set(scanned_labels.map(l => Number(typeof l === 'object' && l !== null ? l.id : l)).filter(Boolean));

            // Reverter etiquetas que foram removidas na edição de volta para 'montada'
            let prevIds = [];
            try {
                const prevParsed = JSON.parse(existingRecord.scanned_labels || '[]');
                if (Array.isArray(prevParsed)) {
                    prevIds = prevParsed.map(l => Number(typeof l === 'object' && l !== null ? l.id : l)).filter(Boolean);
                }
            } catch (e) {}
            const removedIds = prevIds.filter(pid => !disassembledIds.has(pid));
            if (removedIds.length > 0) {
                await runInChunks(removedIds, 15, async (remId) => {
                    await db.run(
                        "UPDATE labels SET status = 'montada', event_id = ?, event_name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'em reutilizacao'",
                        [effectiveEventId, event_name, remId]
                    );
                });
            }

            await runInChunks(disassembledIds, 15, async (labelId) => {
                await db.run(
                    'UPDATE labels SET status = ?, event_id = NULL, event_name = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
                    ['em reutilizacao', labelId]
                );
            });

            if (is_total) {
                const assemblies = effectiveEventId
                    ? await db.all('SELECT event_id, scanned_labels FROM assemblies WHERE event_id = ?', [effectiveEventId])
                    : (await db.all('SELECT event_id, scanned_labels FROM assemblies WHERE event_name = ?', [event_name])).filter(a => !a.event_id);
                const allAssembledIds = new Set();
                for (const a of assemblies) {
                    try {
                        const labels = JSON.parse(a.scanned_labels);
                        if (Array.isArray(labels)) {
                            labels.forEach(l => {
                                allAssembledIds.add(Number(typeof l === 'object' && l !== null ? l.id : l));
                            });
                        }
                    } catch(e) {}
                }

                const disassemblies = effectiveEventId
                    ? await db.all('SELECT event_id, scanned_labels FROM disassemblies WHERE event_id = ?', [effectiveEventId])
                    : (await db.all('SELECT event_id, scanned_labels FROM disassemblies WHERE event_name = ?', [event_name])).filter(d => !d.event_id);
                for (const d of disassemblies) {
                    try {
                        const labels = JSON.parse(d.scanned_labels);
                        if (Array.isArray(labels)) {
                            labels.forEach(l => {
                                disassembledIds.add(Number(typeof l === 'object' && l !== null ? l.id : l));
                            });
                        }
                    } catch(e) {}
                }

                const toConsume = [...allAssembledIds].filter(assembledId => assembledId && !disassembledIds.has(assembledId));
                await runInChunks(toConsume, 15, async (assembledId) => {
                    const upd = await db.run(
                        "UPDATE labels SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'montada'",
                        ['consumida', assembledId]
                    );
                    if (upd && upd.changes > 0) {
                        await db.run(
                            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                            [req.user.id, 'consume', 'label', assembledId, JSON.stringify({ reason: 'Encerrado na desmontagem sem retorno (Edição)', event_name })]
                        );
                    }
                });
            }
        } catch (statusError) {
            console.error('Erro ao atualizar status das etiquetas (não fatal):', statusError);
        }

        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao atualizar desmontagem:', error);
        res.status(500).json({ error: 'Erro ao atualizar desmontagem', details: error.message });
    }
});

module.exports = router;
