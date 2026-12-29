const express = require('express');
const router = express.Router();
const { randomUUID } = require('crypto');
const authService = require('../auth');
const db = require('../database');
const logisticaRoutes = require('./logistica.routes');

// Todas as rotas requerem autenticação
router.use(authService.authMiddleware.bind(authService));

// Executa fn para cada item em lotes paralelos (evita N+1 sequencial que pode estourar o timeout da função)
async function runInChunks(items, size, fn) {
    for (let i = 0; i < items.length; i += size) {
        await Promise.all(items.slice(i, i + size).map(fn));
    }
}

function extractLabelIds(scannedLabels) {
    let parsed = scannedLabels;
    if (typeof parsed === 'string') {
        try { parsed = JSON.parse(parsed); } catch (e) { parsed = []; }
    }
    if (!Array.isArray(parsed)) return [];
    return parsed
        .map(l => Number(typeof l === 'object' && l !== null ? l.id : l))
        .filter(id => Number.isFinite(id) && id > 0);
}

// Vacina anti-divergência: impede que etiquetas 'consumida'/'desfeita' (fora do cofre) ou já montadas em outro evento
// sejam gravadas em uma montagem (evita que erros de digitação inflem o estoque e deixem o pacote real preso no cofre).
async function validateAssembledLabelsInCofre(assembledIds, prevOwnedSet, effectiveEventId, effectiveEventName) {
    const idsToCheck = [...new Set(assembledIds)].filter(id => !prevOwnedSet.has(id));
    if (idsToCheck.length === 0) return null;

    const rowsById = new Map();
    for (let i = 0; i < idsToCheck.length; i += 30) {
        const chunk = idsToCheck.slice(i, i + 30);
        const placeholders = chunk.map(() => '?').join(',');
        const rows = await db.all(
            `SELECT id, note_type, status, event_id, event_name, deleted_at FROM labels WHERE id IN (${placeholders})`,
            chunk
        );
        for (const r of rows) {
            if (r && r.id !== undefined && r.id !== null) {
                rowsById.set(Number(r.id), r);
            }
        }
    }

    const normEventName = String(effectiveEventName || '').trim().toLowerCase();
    for (const lid of idsToCheck) {
        const row = rowsById.get(lid);
        if (!row || row.deleted_at) {
            return `Etiqueta #${lid} não existe ou foi excluída.`;
        }
        const st = row.status ? String(row.status).toLowerCase().trim() : '';
        if (st === 'consumida' || st === 'desfeita') {
            return `Etiqueta #${lid} (${row.note_type}) consta como CONSUMIDA (fora do cofre) e não pode ser montada. Confira o número da etiqueta.`;
        }
        if (st === 'montada') {
            const sameEvent = (effectiveEventId && row.event_id)
                ? String(row.event_id) === String(effectiveEventId)
                : (!effectiveEventId && !row.event_id && normEventName && String(row.event_name || '').trim().toLowerCase() === normEventName);
            if (!sameEvent) {
                return `Etiqueta #${lid} (${row.note_type}) já está montada em outro evento (${row.event_name || 'ativo'}).`;
            }
        }
    }
    return null;
}

// Libera etiquetas que saíram de uma montagem (removidas na edição ou montagem excluída):
// 'montada' -> 'aguardando', SOMENTE se a etiqueta ainda estiver montada neste mesmo evento
// (se já foi montada em outro evento, não mexe).
async function releaseAssemblyLabels(labelIds, events, userId, reason, assemblyId) {
    // Não liberar etiquetas que ainda constam em OUTRA montagem do mesmo evento
    const stillMounted = new Set();
    for (const ev of events) {
        if (!ev || (!ev.event_id && !ev.event_name)) continue;
        const siblings = ev.event_id
            ? await db.all('SELECT id, event_id, scanned_labels FROM assemblies WHERE event_id = ?', [ev.event_id])
            : (await db.all('SELECT id, event_id, scanned_labels FROM assemblies WHERE event_name = ?', [ev.event_name])).filter(a => !a.event_id);
        siblings
            .filter(a => String(a.id) !== String(assemblyId))
            .forEach(a => extractLabelIds(a.scanned_labels).forEach(lid => stillMounted.add(lid)));
    }
    const ids = [...new Set(labelIds)].filter(lid => !stillMounted.has(lid));
    const norm = (v) => String(v || '').trim().toLowerCase();
    const belongs = (label) => events.some(ev => {
        if (!ev) return false;
        // Segregação estrita por SSID: se qualquer um dos lados possui event_id, exigir igualdade de event_id
        if (ev.event_id || label.event_id) {
            return !!ev.event_id && !!label.event_id && String(label.event_id) === String(ev.event_id);
        }
        return !!ev.event_name && norm(label.event_name) === norm(ev.event_name);
    });

    let released = 0;
    for (let i = 0; i < ids.length; i += 30) {
        const chunk = ids.slice(i, i + 30);
        const placeholders = chunk.map(() => '?').join(',');
        const rows = await db.all(`SELECT id, status, event_id, event_name FROM labels WHERE id IN (${placeholders})`, chunk);
        const toRelease = rows.filter(l => l.status === 'montada' && belongs(l));
        await runInChunks(toRelease, 15, async (label) => {
            await db.run('UPDATE labels SET status = ?, event_name = ?, event_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = ?', ['aguardando', null, null, label.id, 'montada']);
            await db.run(
                'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                [userId, 'update', 'label', label.id, JSON.stringify({ status: 'aguardando', reason, from_event: label.event_name || null })]
            );
        });
        released += toRelease.length;
    }
    return released;
}

// TEMPORARY ENDPOINT TO FIX PHANTOMS
router.post('/fix_phantoms', authService.roleMiddleware(['master']), async (req, res) => {
    function getLabelValue(type) {
        if (!type) return 0;
        type = String(type).toLowerCase();
        if (type === '2') return 200;
        if (type === '5' || type === '10') return 300;
        if (type === 'bloco') return 250;
        if (type === 'moedas' || type === 'moeda') return 50;
        if (type === 'moedas_miudas' || type === 'moedas miudas') return 10;
        return 0;
    }

    try {
        const labels = await db.all('SELECT id, note_type FROM labels');
        const labelMap = {};
        labels.forEach(l => labelMap[Number(l.id)] = l.note_type);
        
        const assemblies = await db.all('SELECT * FROM assemblies');
        let fixedCount = 0;
        let anomalies = [];
        
        for (let a of assemblies) {
            if (a.event_name && a.event_name.includes('CAVIL')) continue;
            
            let scannedData = [];
            try { scannedData = JSON.parse(a.scanned_labels); } catch(e) {}
            
            if (a.event_name === '1 ANO COMITIVA') {
                const newScanned = scannedData.filter(lbl => {
                    const id = typeof lbl === 'object' ? lbl.id : lbl;
                    return Number(id) !== 1004;
                });
                
                let newCalc = 0;
                newScanned.forEach(lbl => {
                    const id = typeof lbl === 'object' ? lbl.id : lbl;
                    const type = typeof lbl === 'object' && lbl.note_type ? lbl.note_type : labelMap[id];
                    newCalc += getLabelValue(type);
                });
                newCalc += parseFloat(a.loose_change || 0);
                
                if (newCalc !== parseFloat(a.total_value) || scannedData.length !== newScanned.length) {
                    await db.run('UPDATE assemblies SET total_value = ?, scanned_labels = ? WHERE id = ?', [newCalc, JSON.stringify(newScanned), a.id]);
                    fixedCount++;
                    anomalies.push({ event: a.event_name, newCalc });
                }
                continue;
            }
            
            if (!scannedData || scannedData.length === 0) continue;
            
            let calculatedTotal = 0;
            scannedData.forEach(lbl => {
                const id = typeof lbl === 'object' ? lbl.id : lbl;
                const type = typeof lbl === 'object' && lbl.note_type ? lbl.note_type : labelMap[id];
                calculatedTotal += getLabelValue(type);
            });
            calculatedTotal += parseFloat(a.loose_change || 0);
            
            const currentTotal = parseFloat(a.total_value || 0);
            if (calculatedTotal !== currentTotal) {
                // Respeitar Soberania do Valor Manual: apenas listar divergências sem sobrescrever total_value,
                // exceto se force_overwrite === true for explicitamente enviado.
                if (req.body && req.body.force_overwrite === true) {
                    await db.run('UPDATE assemblies SET total_value = ? WHERE id = ?', [calculatedTotal, a.id]);
                    fixedCount++;
                }
                anomalies.push({ id: a.id, event: a.event_name, currentTotal, calculatedTotal });
            }
        }
        
        res.json({ message: 'Verificação de divergências concluída', fixedCount, anomalies });
    } catch(e) {
        res.status(500).json({ error: e.message });
    }
});

// Salvar uma montagem
router.post('/', async (req, res) => {
    try {
        const { event_id, event_name, total_value, scanned_labels, box_count, box_data, loose_change, client_id, client_name, event_parameters, status, manager_ids } = req.body;

        if (!event_name || total_value === undefined || !scanned_labels) {
            return res.status(400).json({ error: 'event_name, total_value e scanned_labels são obrigatórios' });
        }

        const effectiveEventId = (event_id && String(event_id).trim() !== '') ? String(event_id).trim() : randomUUID();
        const assembledIdsToCheck = [...new Set(extractLabelIds(scanned_labels))];
        if (assembledIdsToCheck.length > 0) {
            const validationErr = await validateAssembledLabelsInCofre(assembledIdsToCheck, new Set(), effectiveEventId, event_name);
            if (validationErr) {
                return res.status(400).json({ error: validationErr });
            }
        }
        const scannedLabelsJson = typeof scanned_labels === 'string' ? scanned_labels : JSON.stringify(scanned_labels);
        const boxes = box_count || 0;
        const boxDataJson = box_data ? (typeof box_data === 'string' ? box_data : JSON.stringify(box_data)) : '[]';
        const looseChangeVal = parseFloat(loose_change) || 0;
        const clientId = client_id ? String(client_id) : null;
        const clientName = client_name || null;
        const eventParamsJson = event_parameters ? (typeof event_parameters === 'string' ? event_parameters : JSON.stringify(event_parameters)) : null;
        const assemblyStatus = status || 'aguardando';

        let managerIdsJson = null;
        if (manager_ids) {
            managerIdsJson = typeof manager_ids === 'string' ? manager_ids : JSON.stringify(manager_ids);
        } else if (event_parameters && typeof event_parameters === 'object' && Array.isArray(event_parameters.manager_ids)) {
            managerIdsJson = JSON.stringify(event_parameters.manager_ids);
        }

        const result = await db.run(
            `INSERT INTO assemblies (event_id, event_name, total_value, scanned_labels, box_count, box_data, loose_change, created_by, client_id, client_name, event_parameters, status, manager_ids)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [effectiveEventId, event_name, parseFloat(total_value), scannedLabelsJson, boxes, boxDataJson, looseChangeVal, req.user.id, clientId, clientName, eventParamsJson, assemblyStatus, managerIdsJson]
        );

        const assemblyId = result.id || result.lastID;

        // Registrar log de auditoria
        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, 'create', 'assembly', assemblyId, JSON.stringify({ event_name, event_id: effectiveEventId, total_value, label_count: extractLabelIds(scanned_labels).length, box_count: boxes })]
        );

        // --- Lógica de Ciclo de Vida (Status da Etiqueta) ---
        try {
            const assembledIds = [...new Set(extractLabelIds(scanned_labels))];
            await runInChunks(assembledIds, 15, async (labelId) => {
                await db.run('UPDATE labels SET status = ?, event_name = ?, event_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', ['montada', event_name, effectiveEventId, labelId]);
                await db.run(
                    'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                    [req.user.id, 'update', 'label', labelId, JSON.stringify({ status: 'montada', event_name, event_id: effectiveEventId })]
                );
            });
        } catch (statusError) {
            console.error('Erro ao atualizar status das etiquetas (não fatal):', statusError);
        }
        // ---------------------------------------------------

        // --- Retorno automático para a Logística (Troco Pendente -> Troco OK) ---
        let logisticaSync = { updatedCount: 0 };
        try {
            if (typeof logisticaRoutes.syncTrocoStatusToLogistica === 'function') {
                logisticaSync = await logisticaRoutes.syncTrocoStatusToLogistica({
                    eventName: event_name,
                    eventParameters: event_parameters,
                    isTrocoOk: true,
                    username: req.user && req.user.username
                });
            }
        } catch (syncError) {
            console.error('Erro ao sincronizar Troco OK na Logística (não fatal):', syncError);
        }

        res.status(201).json({
            success: true,
            assemblyId,
            event_id: effectiveEventId,
            logisticaSynced: logisticaSync.updatedCount > 0,
            logisticaUpdatedCount: logisticaSync.updatedCount
        });
    } catch (error) {
        console.error('Erro ao salvar montagem:', error);
        res.status(500).json({ error: 'Erro ao salvar montagem', details: error.message });
    }
});

// Editar uma montagem (suporta atualização completa ou parcial, ex: atualização de event_parameters/gerente)
router.put('/:id', async (req, res) => {
    try {
        const id = req.params.id;
        const { event_id, event_name, total_value, scanned_labels, box_count, box_data, loose_change, client_id, client_name, event_parameters, status, manager_ids } = req.body;

        const existingRecord = await db.get(`SELECT * FROM assemblies WHERE id = ?`, [id]);
        if (!existingRecord) return res.status(404).json({ error: 'Montagem não encontrada' });

        // Atualização parcial (ex: updateManagerSelect enviando apenas event_parameters e/ou manager_ids)
        const isPartialUpdate = (event_name === undefined && total_value === undefined && scanned_labels === undefined);
        if (isPartialUpdate) {
            const nextParamsJson = event_parameters !== undefined
                ? (typeof event_parameters === 'string' ? event_parameters : JSON.stringify(event_parameters))
                : (existingRecord.event_parameters || null);
            let nextManagerIds = existingRecord.manager_ids || null;
            if (manager_ids !== undefined) {
                nextManagerIds = typeof manager_ids === 'string' ? manager_ids : JSON.stringify(manager_ids);
            } else if (event_parameters !== undefined) {
                try {
                    const parsedP = typeof event_parameters === 'string' ? JSON.parse(event_parameters) : event_parameters;
                    if (parsedP && Array.isArray(parsedP.manager_ids)) {
                        nextManagerIds = JSON.stringify(parsedP.manager_ids);
                    }
                } catch (e) {}
            }
            await db.run(
                `UPDATE assemblies SET event_parameters = ?, manager_ids = ? WHERE id = ?`,
                [nextParamsJson, nextManagerIds, id]
            );
            await db.invalidateCache('blacklist_stats_data');
            return res.json({ success: true });
        }

        if (!event_name || total_value === undefined || !scanned_labels) {
            return res.status(400).json({ error: 'event_name, total_value e scanned_labels são obrigatórios' });
        }

        const effectiveEventId = (event_id && String(event_id).trim() !== '')
            ? String(event_id).trim()
            : (existingRecord.event_id || randomUUID());
        const prevOwnedSet = new Set(extractLabelIds(existingRecord.scanned_labels));
        const nextAssembledIds = [...new Set(extractLabelIds(scanned_labels))];
        if (nextAssembledIds.length > 0) {
            const validationErr = await validateAssembledLabelsInCofre(nextAssembledIds, prevOwnedSet, effectiveEventId, event_name);
            if (validationErr) {
                return res.status(400).json({ error: validationErr });
            }
        }
        const scannedLabelsJson = typeof scanned_labels === 'string' ? scanned_labels : JSON.stringify(scanned_labels);
        const newTotalValue = parseFloat(total_value);
        const boxes = box_count !== undefined ? box_count : (existingRecord.box_count || 0);
        const boxDataJson = box_data !== undefined ? (typeof box_data === 'string' ? box_data : JSON.stringify(box_data)) : (existingRecord.box_data || '[]');
        const looseChangeVal = loose_change !== undefined ? (parseFloat(loose_change) || 0) : (parseFloat(existingRecord.loose_change) || 0);
        const clientId = client_id !== undefined ? (client_id ? String(client_id) : null) : (existingRecord.client_id || null);
        const clientName = client_name !== undefined ? (client_name || null) : (existingRecord.client_name || null);
        const eventParamsJson = event_parameters !== undefined
            ? (event_parameters ? (typeof event_parameters === 'string' ? event_parameters : JSON.stringify(event_parameters)) : null)
            : (existingRecord.event_parameters || null);
        const assemblyStatus = status || existingRecord.status || 'aguardando';

        let managerIdsJson = existingRecord.manager_ids || null;
        if (manager_ids !== undefined) {
            managerIdsJson = manager_ids ? (typeof manager_ids === 'string' ? manager_ids : JSON.stringify(manager_ids)) : null;
        } else if (event_parameters) {
            try {
                const parsedP = typeof event_parameters === 'string' ? JSON.parse(event_parameters) : event_parameters;
                if (parsedP && Array.isArray(parsedP.manager_ids)) {
                    managerIdsJson = JSON.stringify(parsedP.manager_ids);
                }
            } catch (e) {}
        }

        await db.run(
            `UPDATE assemblies 
             SET event_id = ?, event_name = ?, total_value = ?, scanned_labels = ?, box_count = ?, box_data = ?, loose_change = ?, client_id = ?, client_name = ?, event_parameters = ?, created_by = ?, status = ?, manager_ids = ?
             WHERE id = ?`,
            [effectiveEventId, event_name, newTotalValue, scannedLabelsJson, boxes, boxDataJson, looseChangeVal, clientId, clientName, eventParamsJson, req.user.id, assemblyStatus, managerIdsJson, id]
        );

        // Registrar log de auditoria
        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, 'update', 'assembly', id, JSON.stringify({ event_name, event_id: effectiveEventId, total_value, label_count: extractLabelIds(scanned_labels).length, box_count: boxes })]
        );

        // --- Lógica de Ciclo de Vida (Status da Etiqueta) ---
        try {
            const assembledIds = [...new Set(extractLabelIds(scanned_labels))];
            await runInChunks(assembledIds, 15, async (labelId) => {
                await db.run('UPDATE labels SET status = ?, event_name = ?, event_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', ['montada', event_name, effectiveEventId, labelId]);
                await db.run(
                    'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                    [req.user.id, 'update', 'label', labelId, JSON.stringify({ status: 'montada', event_name, event_id: effectiveEventId })]
                );
            });

            // Etiquetas removidas nesta edição
            const newIdsSet = new Set(assembledIds);
            const removedIds = extractLabelIds(existingRecord.scanned_labels).filter(lid => !newIdsSet.has(lid));
            if (removedIds.length > 0) {
                await releaseAssemblyLabels(
                    removedIds,
                    [{ event_id: existingRecord.event_id, event_name: existingRecord.event_name }, { event_id: effectiveEventId, event_name }],
                    req.user.id,
                    'Removida da montagem (edição)',
                    id
                );
            }
        } catch (statusError) {
            console.error('Erro ao atualizar status das etiquetas (não fatal):', statusError);
        }
        // ---------------------------------------------------

        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao atualizar montagem:', error);
        res.status(500).json({ error: 'Erro ao atualizar montagem' });
    }
});

// Atualizar apenas o cliente da montagem
router.patch('/:id/client', async (req, res) => {
    try {
        const id = req.params.id;
        const { client_id, client_name } = req.body;
        
        await db.run(
            'UPDATE assemblies SET client_id = ?, client_name = ? WHERE id = ?',
            [client_id || null, client_name || null, id]
        );

        // Registrar log de auditoria
        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, 'update_client', 'assembly', id, JSON.stringify({ client_id, client_name })]
        );

        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao atualizar cliente da montagem:', error);
        res.status(500).json({ error: 'Erro ao atualizar cliente da montagem' });
    }
});

// Deletar uma montagem
router.delete('/:id', async (req, res) => {
    try {
        const id = req.params.id;

        const assembly = await db.get('SELECT created_by, event_id, event_name, scanned_labels, event_parameters FROM assemblies WHERE id = ?', [id]);

        // --- AutorizaÃ§Ã£o ---
        if (req.user.role !== 'master') {
            if (!assembly || assembly.created_by !== req.user.id) {
                return res.status(403).json({ error: 'VocÃª nÃ£o tem permissÃ£o para excluir esta montagem.' });
            }
        }

        // Registrar log de auditoria ANTES de deletar
        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, 'delete', 'assembly', id, JSON.stringify({ action: 'deleted' })]
        );

        await db.run('DELETE FROM assemblies WHERE id = ?', [id]);

        // Liberar etiquetas desta montagem (antes ficavam 'montada' para sempre e não podiam ser montadas de novo)
        try {
            const labelIds = assembly ? extractLabelIds(assembly.scanned_labels) : [];
            if (labelIds.length > 0) {
                await releaseAssemblyLabels(
                    labelIds,
                    [{ event_id: assembly.event_id, event_name: assembly.event_name }],
                    req.user.id,
                    'Montagem excluída',
                    id
                );
            }
        } catch (releaseError) {
            console.error('Erro ao liberar etiquetas da montagem excluída (não fatal):', releaseError);
        }

        // Reverter Troco OK -> Troco Pendente na Logística caso não haja outra montagem para o evento
        try {
            if (assembly && typeof logisticaRoutes.syncTrocoStatusToLogistica === 'function') {
                await logisticaRoutes.syncTrocoStatusToLogistica({
                    eventName: assembly.event_name,
                    eventParameters: assembly.event_parameters,
                    isTrocoOk: false,
                    username: req.user && req.user.username,
                    excludeAssemblyId: id
                });
            }
        } catch (syncError) {
            console.error('Erro ao reverter Troco Pendente na Logística (não fatal):', syncError);
        }

        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao deletar montagem:', error);
        res.status(500).json({ error: 'Erro ao deletar montagem' });
    }
});

// Listar montagens (histÃ³rico)
router.get('/', async (req, res) => {
    try {
        const fields = req.query.exclude_labels === 'true' 
            ? 'a.id, a.event_id, a.event_name, a.total_value, a.box_count, a.box_data, a.loose_change, a.client_id, a.client_name, a.event_parameters, a.status, a.created_at, a.created_by, a.manager_ids' 
            : 'a.*';

        let sql = `
            SELECT ${fields}, u.username as created_by_username
            FROM assemblies a
            LEFT JOIN users u ON a.created_by = u.id
        `;
        const params = [];
        const conditions = [];

        let filterByDisassemblyDate = false;
        let disEventIdsInRange = new Set();
        let disEventNamesInRange = new Set();
        let allDisEventIds = new Set();
        let allDisEventNames = new Set();

        if (req.query.date_type === 'desmontagem' && req.query.start_date && req.query.end_date) {
            filterByDisassemblyDate = true;
            const [disInRange, allDis] = await Promise.all([
                db.all(`SELECT event_name, event_id, created_at FROM disassemblies WHERE date(created_at) >= ? AND date(created_at) <= ?`, [req.query.start_date, req.query.end_date]),
                db.all(`SELECT event_name, event_id FROM disassemblies`)
            ]);
            disInRange.forEach(d => {
                if (d.event_id) disEventIdsInRange.add(String(d.event_id));
                else if (d.event_name) disEventNamesInRange.add(String(d.event_name).trim().toLowerCase());
            });
            allDis.forEach(d => {
                if (d.event_id) allDisEventIds.add(String(d.event_id));
                else if (d.event_name) allDisEventNames.add(String(d.event_name).trim().toLowerCase());
            });
        } else {
            if (req.query.start_date) {
                conditions.push(`date(a.created_at) >= ?`);
                params.push(req.query.start_date);
            }
            if (req.query.end_date) {
                conditions.push(`date(a.created_at) <= ?`);
                params.push(req.query.end_date);
            }
        }

        if (req.query.client_id) {
            conditions.push(`a.client_id = ?`);
            params.push(String(req.query.client_id));
        }

        if (req.query.event_id) {
            conditions.push(`a.event_id = ?`);
            params.push(String(req.query.event_id));
        } else if (req.query.event_name) {
            conditions.push(`LOWER(a.event_name) = ?`);
            params.push(String(req.query.event_name).toLowerCase());
        }

        if (req.query.id) {
            conditions.push(`a.id = ?`);
            params.push(String(req.query.id));
        }

        if (conditions.length > 0) {
            sql += ` WHERE ` + conditions.join(' AND ');
        }

        sql += ` ORDER BY a.created_at DESC`;
        
        if (!req.query.id && !req.query.event_id) {
            sql += ' LIMIT 500';
        }

        let assemblies = await db.all(sql, params);

        if (filterByDisassemblyDate) {
            assemblies = assemblies.filter(a => {
                if (a.event_id) {
                    const eid = String(a.event_id);
                    return disEventIdsInRange.has(eid) || !allDisEventIds.has(eid);
                }
                const ename = String(a.event_name || '').trim().toLowerCase();
                return disEventNamesInRange.has(ename) || !allDisEventNames.has(ename);
            });
        }
        
        // OPTIMIZATION: Calculate label_count but keep scanned_labels for frontend logic
        if (!req.query.id) {
            for (let a of assemblies) {
                if (a.scanned_labels) {
                    try {
                        a.label_count = JSON.parse(a.scanned_labels).length;
                    } catch (e) {
                        a.label_count = 0;
                    }
                }
            }
        }
        
        if (req.query.simple !== 'true') {
            // Count photos per assembly using cached data (evita ler TODAS as fotos a cada chamada)
            const PHOTO_CACHE_TTL = 10 * 60 * 1000; // 10 minutos
            const photoData = await db.getCachedData('assembly_photo_counts', PHOTO_CACHE_TTL, async () => {
                const photoCountsRaw = await db.all('SELECT assembly_id FROM assembly_photos');
                const counts = {};
                photoCountsRaw.forEach(p => {
                    if (!counts[p.assembly_id]) counts[p.assembly_id] = 0;
                    counts[p.assembly_id]++;
                });
                return { counts };
            });
            const photoCounts = photoData.counts || {};
            assemblies.forEach(a => {
                a.photo_count = photoCounts[a.id] || 0;
            });

            // Enriquecer dados de etiquetas para exibir tipos corretos nos detalhes
            {
                const labelIds = new Set();
                assemblies.forEach(a => {
                    if (a.scanned_labels) {
                        try {
                            const parsed = JSON.parse(a.scanned_labels);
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
                
                // Buscar as etiquetas em lotes de 30
                const chunkSize = 30;
                for (let i = 0; i < idArray.length; i += chunkSize) {
                    const chunk = idArray.slice(i, i + chunkSize);
                    const placeholders = chunk.map(() => '?').join(',');
                    const fetchedLabels = await db.all(`SELECT id, code, note_type, status FROM labels WHERE id IN (${placeholders})`, chunk);
                    fetchedLabels.forEach(l => {
                        if (l) labelMap[String(l.id)] = l;
                    });
                }

                assemblies.forEach(a => {
                    if (a.scanned_labels) {
                        try {
                            const parsed = JSON.parse(a.scanned_labels);
                            a.scanned_labels_data = parsed.map(lbl => {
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
            }

            // Fetch managers to attach names
            try {
                const managersData = await db.getCachedData('managers_lookup', 5 * 60 * 1000, async () => {
                    const managersDb = await db.all('SELECT id, name FROM managers');
                    const map = {};
                    managersDb.forEach(m => { map[String(m.id)] = m.name; });
                    return { map };
                });
                const managerMap = managersData.map || {};

                for (let a of assemblies) {
                    let managerNames = [];
                    let mIdsRaw = a.manager_ids;
                    if (!mIdsRaw && a.event_parameters) {
                        try {
                            const params = typeof a.event_parameters === 'string' ? JSON.parse(a.event_parameters) : a.event_parameters;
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
                        a.manager_names = managerNames.join(', ');
                    }
                }
            } catch (e) {
                console.error('Erro ao buscar gerentes para histórico:', e);
            }
        }

        res.json(assemblies);
    } catch (error) {
        console.error('Erro ao listar montagens:', error);
        res.status(500).json({ error: 'Erro ao listar montagens' });
    }
});

// ========== FOTOS DA MONTAGEM ==========

// Upload de foto (base64)
router.post('/:id/photos', async (req, res) => {
    try {
        const assemblyId = req.params.id;
        const { image, filename } = req.body;

        if (!image) {
            return res.status(400).json({ error: 'Imagem (base64) Ã© obrigatÃ³ria' });
        }

        const result = await db.run(
            `INSERT INTO assembly_photos (assembly_id, image, filename, created_by, created_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`,
            [parseInt(assemblyId), image, filename || 'foto.jpg', req.user.id]
        );
        await db.invalidateCache('assembly_photo_counts');

        res.status(201).json({ success: true, photoId: result.id || result.lastID });
    } catch (error) {
        console.error('Erro ao salvar foto:', error);
        res.status(500).json({ error: 'Erro ao salvar foto' });
    }
});

// Listar fotos de uma montagem
router.get('/:id/photos', async (req, res) => {
    try {
        const assemblyId = req.params.id;
        const photos = await db.all(
            `SELECT id, assembly_id, filename, image, created_at FROM assembly_photos WHERE assembly_id = ? ORDER BY created_at DESC`,
            [parseInt(assemblyId)]
        );
        res.json(photos);
    } catch (error) {
        console.error('Erro ao listar fotos:', error);
        res.status(500).json({ error: 'Erro ao listar fotos' });
    }
});

// Deletar uma foto
router.delete('/:id/photos/:photoId', async (req, res) => {
    try {
        const photoId = parseInt(req.params.photoId);

        // AutorizaÃ§Ã£o: sÃ³ master ou quem criou pode deletar
        if (req.user.role !== 'master') {
            const photo = await db.get('SELECT created_by FROM assembly_photos WHERE id = ?', [photoId]);
            if (!photo || photo.created_by !== req.user.id) {
                return res.status(403).json({ error: 'VocÃª nÃ£o tem permissÃ£o para excluir esta foto.' });
            }
        }

        await db.run('DELETE FROM assembly_photos WHERE id = ?', [photoId]);
        await db.invalidateCache('assembly_photo_counts');
        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao deletar foto:', error);
        res.status(500).json({ error: 'Erro ao deletar foto' });
    }
});

router.get('/debug/3295', async (req, res) => {
    try {
        const assemblies = await db.all('SELECT * FROM assemblies');
        const result = [];
        assemblies.forEach(a => {
            try {
                const lbls = JSON.parse(a.scanned_labels || '[]');
                if(lbls.find(l => (l.id == 3295 || l == 3295))) {
                    result.push({ id: a.id, name: a.event_name, date: a.created_at });
                }
            } catch(e) {}
        });
        res.json({ found: result });
    } catch(e) {
        res.status(500).json({ error: e.message });
    }
});

// Busca pontual de etiquetas para Detalhamento de Desmontagem (em lotes de 30 para respeitar o limite do Firestore IN)
router.post('/labels_by_ids', async (req, res) => {
    try {
        const { ids } = req.body;
        if (!ids || !Array.isArray(ids) || ids.length === 0) return res.json({});
        
        const result = {};
        const uniqueIds = [...new Set(ids)];
        for (let i = 0; i < uniqueIds.length; i += 30) {
            const chunk = uniqueIds.slice(i, i + 30);
            const placeholders = chunk.map(() => '?').join(',');
            const rows = await db.all(`SELECT id, scanned_labels FROM assemblies WHERE id IN (${placeholders})`, chunk);
            rows.forEach(r => {
                result[r.id] = r.scanned_labels;
            });
        }
        
        res.json(result);
    } catch(e) {
        res.status(500).json({ error: e.message });
    }
});

module.exports = router;

