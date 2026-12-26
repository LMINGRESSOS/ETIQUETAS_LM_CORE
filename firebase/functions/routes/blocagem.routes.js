const express = require('express');
const router = express.Router();
const { FieldValue } = require('firebase-admin/firestore');
const db = require('../database');
const auth = require('../auth');

// Middleware de autenticação
router.use(auth.authMiddleware.bind(auth));

const TYPE_KEYS = ['tipo_2', 'tipo_5', 'tipo_10', 'tipo_bloco', 'tipo_moedas', 'tipo_moedas_miudas'];
const COFRE_DEFAULT_MAX_IDLE_DAYS = 14;

function emptyCounts() {
    return {
        tipo_2: 0,
        tipo_5: 0,
        tipo_10: 0,
        tipo_bloco: 0,
        tipo_moedas: 0,
        tipo_moedas_miudas: 0
    };
}

function normalizeTypeKey(noteType) {
    const t = String(noteType || '').toLowerCase().trim();
    if (t === '2' || t === 'tipo_2') return 'tipo_2';
    if (t === '5' || t === 'tipo_5') return 'tipo_5';
    if (t === '10' || t === 'tipo_10') return 'tipo_10';
    if (t === 'bloco' || t === 'tipo_bloco') return 'tipo_bloco';
    if (t === 'moedas' || t === 'tipo_moedas') return 'tipo_moedas';
    if (t === 'moedas_miudas' || t === 'moedas miudas' || t === 'moedas miúdas' || t === 'tipo_moedas_miudas') {
        return 'tipo_moedas_miudas';
    }
    return null;
}

function isDrawerStatus(status) {
    if (status === null || status === undefined) return true;
    const s = String(status).toLowerCase().trim();
    return s === '' || s === 'aguardando' || s === 'em reutilizacao' || s === 'reaproveitada';
}

function parseDateMs(val) {
    if (!val) return 0;
    if (typeof val === 'number') return val;
    if (typeof val.toMillis === 'function') return val.toMillis();
    const s = String(val).trim();
    if (!s) return 0;
    // generation_datetime sem timezone (ex: '2026-12-24T15:30:00') está no horário local BRT (-03:00)
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s)) {
        const ms = new Date(`${s}-03:00`).getTime();
        return Number.isNaN(ms) ? 0 : ms;
    }
    const ms = new Date(s).getTime();
    return Number.isNaN(ms) ? 0 : ms;
}

function getLabelActivityMs(row) {
    return Math.max(
        parseDateMs(row.updated_at),
        parseDateMs(row.generation_datetime),
        parseDateMs(row.created_at)
    );
}

function getLabelPrintMs(row) {
    return parseDateMs(row.generation_datetime) || parseDateMs(row.created_at);
}

async function runInChunks(items, chunkSize, fn) {
    const arr = Array.from(items);
    for (let i = 0; i < arr.length; i += chunkSize) {
        await Promise.all(arr.slice(i, i + chunkSize).map(fn));
    }
}

async function commitBatchUpdates(updates) {
    if (!updates || updates.length === 0) return;
    const fdb = db.db;
    const BATCH_SIZE = 400;
    for (let i = 0; i < updates.length; i += BATCH_SIZE) {
        const batch = fdb.batch();
        const slice = updates.slice(i, i + BATCH_SIZE);
        for (const item of slice) {
            batch.update(item.ref, item.data);
        }
        await batch.commit();
    }
}

function safeJsonParse(raw, fallback) {
    if (raw === null || raw === undefined) return fallback;
    if (typeof raw === 'object') return raw;
    try {
        return JSON.parse(raw);
    } catch (e) {
        return fallback;
    }
}

async function fetchCandidateTrocoLabels() {
    // IMPORTANTE: database.js exige placeholders '?' dentro de IN (?, ?, ...)
    const byStatus = await db.all(
        `SELECT id, code, note_type, status, event_id, event_name, generation_datetime, updated_at, created_at
         FROM labels
         WHERE deleted_at IS NULL AND status IN (?, ?, ?, ?)`,
        ['aguardando', 'em reutilizacao', 'reaproveitada', 'montada']
    );

    // Capturar também eventuais etiquetas recém-inseridas cujo campo status tenha ficado nulo/ausente
    const recentCutoff = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const recentCreated = await db.all(
        `SELECT id, code, note_type, status, event_id, event_name, generation_datetime, updated_at, created_at
         FROM labels
         WHERE deleted_at IS NULL AND DATE(created_at) >= ?`,
        [recentCutoff]
    );

    const mapById = new Map();
    for (const row of byStatus) {
        if (!row || row.deleted_at) continue;
        mapById.set(Number(row.id), row);
    }
    for (const row of recentCreated) {
        if (!row || row.deleted_at) continue;
        const st = row.status ? String(row.status).toLowerCase().trim() : '';
        if (st === 'consumida' || st === 'desfeita') continue;
        const numId = Number(row.id);
        if (!mapById.has(numId)) {
            mapById.set(numId, row);
        }
    }

    return Array.from(mapById.values());
}

async function filterValidMontadaAndDrawer(allCandidates) {
    const rawMontadas = [];
    const drawerLabels = [];

    for (const row of allCandidates) {
        const st = row.status ? String(row.status).toLowerCase().trim() : '';
        if (st === 'consumida' || st === 'desfeita') continue;
        if (st === 'montada') {
            rawMontadas.push(row);
        } else if (isDrawerStatus(row.status)) {
            drawerLabels.push(row);
        }
    }

    // Verificar se algum evento das etiquetas montadas já teve desmontagem finalizada
    const uniqueEventIds = [...new Set(rawMontadas.map(l => l.event_id).filter(Boolean))];
    const uniqueLegacyNames = [...new Set(rawMontadas.filter(l => !l.event_id && l.event_name).map(l => l.event_name))];
    const finalizedEventIds = new Set();
    const finalizedLegacyNames = new Set();

    for (let i = 0; i < uniqueEventIds.length; i += 30) {
        const chunk = uniqueEventIds.slice(i, i + 30);
        const placeholders = chunk.map(() => '?').join(',');
        const disRows = await db.all(
            `SELECT event_id, is_total, justification FROM disassemblies WHERE event_id IN (${placeholders})`,
            chunk
        );
        disRows.forEach(d => {
            if (Number(d.is_total) === 1 || (d.justification && String(d.justification).trim() !== '')) {
                if (d.event_id) finalizedEventIds.add(d.event_id);
            }
        });
    }

    for (let i = 0; i < uniqueLegacyNames.length; i += 30) {
        const chunk = uniqueLegacyNames.slice(i, i + 30);
        const placeholders = chunk.map(() => '?').join(',');
        const disRows = await db.all(
            `SELECT event_id, event_name, is_total, justification FROM disassemblies WHERE event_name IN (${placeholders})`,
            chunk
        );
        disRows.forEach(d => {
            if (!d.event_id && (Number(d.is_total) === 1 || (d.justification && String(d.justification).trim() !== ''))) {
                if (d.event_name) finalizedLegacyNames.add(String(d.event_name).trim().toLowerCase());
            }
        });
    }

    const validMontadas = [];
    const orphanMontadaIds = [];

    for (const row of rawMontadas) {
        const isFinalized = row.event_id
            ? finalizedEventIds.has(row.event_id)
            : (row.event_name && finalizedLegacyNames.has(String(row.event_name).trim().toLowerCase()));
        if (isFinalized) {
            orphanMontadaIds.push(Number(row.id));
        } else {
            validMontadas.push(row);
        }
    }

    // Auto-corrigir em background eventuais etiquetas órfãs de eventos já encerrados
    if (orphanMontadaIds.length > 0) {
        runInChunks(orphanMontadaIds, 15, async (id) => {
            await db.run(
                "UPDATE labels SET status = 'consumida', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'montada'",
                [id]
            );
        }).catch(err => console.error('Erro ao limpar etiquetas montadas órfãs:', err));
    }

    return { validMontadas, drawerLabels };
}

async function computeTrocoStock() {
    const [candidates, balancoRow] = await Promise.all([
        fetchCandidateTrocoLabels(),
        db.get('SELECT * FROM blocagem_balanco WHERE scope = ?', ['troco'])
    ]);

    const { validMontadas, drawerLabels } = await filterValidMontadaAndDrawer(candidates);

    const montadaCounts = emptyCounts();
    for (const row of validMontadas) {
        const key = normalizeTypeKey(row.note_type);
        if (key) montadaCounts[key]++;
    }

    const drawerByType = {
        tipo_2: [],
        tipo_5: [],
        tipo_10: [],
        tipo_bloco: [],
        tipo_moedas: [],
        tipo_moedas_miudas: []
    };

    let manualOffset = emptyCounts();
    let balancoInfo = null;

    if (balancoRow && balancoRow.calibrated_at) {
        const calibratedMs = parseDateMs(balancoRow.calibrated_at);
        const parsedOffset = safeJsonParse(balancoRow.manual_offset, {});
        for (const k of TYPE_KEYS) {
            manualOffset[k] = Math.max(0, parseInt(parsedOffset[k], 10) || 0);
        }

        const keptIdsArr = safeJsonParse(balancoRow.kept_active_ids, []);
        const keptSet = new Set(Array.isArray(keptIdsArr) ? keptIdsArr.map(Number) : []);

        for (const row of drawerLabels) {
            const key = normalizeTypeKey(row.note_type);
            if (key) drawerByType[key].push(row);
        }

        // Auto-conciliação 1-para-1 (apenas para Balanço manual por quantidade; na Auditoria todas as etiquetas não lidas já viraram consumidas)
        let balancoChanged = false;
        const displacedDrawerIds = new Set();

        if (balancoRow.mode !== 'auditoria') {
            for (const row of [...validMontadas, ...drawerLabels]) {
                const idNum = Number(row.id);
                if (keptSet.has(idNum)) continue;

                const printMs = getLabelPrintMs(row);
                const isPreBalancoLabel = calibratedMs > 0 && printMs > 0 && printMs < (calibratedMs - 60 * 1000);
                if (!isPreBalancoLabel) continue;

                const key = normalizeTypeKey(row.note_type);
                if (!key) continue;

                keptSet.add(idNum);
                balancoChanged = true;

                if (manualOffset[key] > 0) {
                    manualOffset[key]--;
                } else {
                    // Substituir o slot de gaveta pré-balanço mais antigo do mesmo tipo para não duplicar estoque
                    const candidatesToSwap = drawerByType[key]
                        .filter(d => Number(d.id) !== idNum && !displacedDrawerIds.has(Number(d.id)) && keptSet.has(Number(d.id)))
                        .sort((a, b) => getLabelActivityMs(a) - getLabelActivityMs(b));
                    if (candidatesToSwap.length > 0) {
                        const victim = candidatesToSwap[0];
                        const victimId = Number(victim.id);
                        displacedDrawerIds.add(victimId);
                        keptSet.delete(victimId);
                    }
                }
            }
        }

        if (displacedDrawerIds.size > 0) {
            for (const k of TYPE_KEYS) {
                drawerByType[k] = drawerByType[k].filter(d => !displacedDrawerIds.has(Number(d.id)));
            }
            await runInChunks(displacedDrawerIds, 15, async (id) => {
                await db.run("UPDATE labels SET status = 'desfeita', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [id]);
            });
        }

        if (balancoChanged) {
            await db.run(
                'UPDATE blocagem_balanco SET manual_offset = ?, kept_active_ids = ? WHERE scope = ?',
                [JSON.stringify(manualOffset), JSON.stringify(Array.from(keptSet)), 'troco']
            );
        }

        balancoInfo = {
            mode: balancoRow.mode || 'balanco',
            calibrated_at: balancoRow.calibrated_at,
            calibrated_by: balancoRow.calibrated_by || null,
            notes: balancoRow.notes || null
        };
    } else {
        // Sem balanço manual salvo: considerar no Cofre apenas etiquetas com giro operacional recente (<= 14 dias)
        const nowMs = Date.now();
        const maxIdleMs = COFRE_DEFAULT_MAX_IDLE_DAYS * 24 * 60 * 60 * 1000;
        for (const row of drawerLabels) {
            const actMs = getLabelActivityMs(row);
            if (actMs > 0 && (nowMs - actMs) <= maxIdleMs) {
                const key = normalizeTypeKey(row.note_type);
                if (key) drawerByType[key].push(row);
            }
        }
    }

    const cofreCounts = emptyCounts();
    const sistemaCounts = emptyCounts();

    for (const k of TYPE_KEYS) {
        cofreCounts[k] = Math.max(0, drawerByType[k].length + (manualOffset[k] || 0));
        sistemaCounts[k] = cofreCounts[k] + montadaCounts[k];
    }

    return {
        sistema: sistemaCounts,
        cofre: cofreCounts,
        montada: montadaCounts,
        balanco: balancoInfo,
        _internal: { validMontadas, drawerByType, manualOffset, balancoRow }
    };
}

// GET /api/blocagem/previsao?month=YYYY-MM
// Retorna a previsão para o mês informado (ou mês atual)
router.get('/previsao', async (req, res) => {
    try {
        const month = req.query.month || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 7);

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
                ...emptyCounts(),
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
// Retorna a previsão do mês e o estoque físico real do setor de Troco (No Cofre + Em Montagem na Rua)
router.get('/status', async (req, res) => {
    try {
        const month = req.query.month || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 7);

        const [previsaoRow, stock] = await Promise.all([
            db.get('SELECT * FROM blocagem_previsoes WHERE month = ?', [month]),
            computeTrocoStock()
        ]);

        res.json({
            previsao: previsaoRow || { month, ...emptyCounts() },
            sistema: stock.sistema,
            cofre: stock.cofre,
            montada: stock.montada,
            balanco: stock.balanco
        });
    } catch (error) {
        console.error('Erro ao buscar status da blocagem:', error);
        res.status(500).json({ error: 'Erro ao buscar status da blocagem' });
    }
});

// POST /api/blocagem/balanco
// Sincroniza a quantidade física real do Cofre/Gaveta por tipo (mantendo Em Montagem intacto)
router.post('/balanco', async (req, res) => {
    try {
        const targetCofre = emptyCounts();
        for (const k of TYPE_KEYS) {
            const raw = req.body[k];
            const val = raw === '' || raw === undefined || raw === null ? 0 : parseInt(raw, 10);
            if (Number.isNaN(val) || val < 0 || val > 50000) {
                return res.status(400).json({ error: `Quantidade inválida para ${k}` });
            }
            targetCofre[k] = val;
        }

        const notes = req.body.notes ? String(req.body.notes).trim().slice(0, 300) : null;

        const candidates = await fetchCandidateTrocoLabels();
        const { validMontadas, drawerLabels } = await filterValidMontadaAndDrawer(candidates);

        const drawerAllByType = {
            tipo_2: [],
            tipo_5: [],
            tipo_10: [],
            tipo_bloco: [],
            tipo_moedas: [],
            tipo_moedas_miudas: []
        };

        for (const row of drawerLabels) {
            const key = normalizeTypeKey(row.note_type);
            if (key) drawerAllByType[key].push(row);
        }

        const newManualOffset = emptyCounts();
        const keptActiveIds = validMontadas.map(l => Number(l.id));
        const idsToMarkDesfeita = [];
        const idsToNormalizeAguardando = [];

        for (const k of TYPE_KEYS) {
            const sorted = drawerAllByType[k].sort((a, b) => getLabelActivityMs(b) - getLabelActivityMs(a));
            const desired = targetCofre[k];

            if (sorted.length > desired) {
                const kept = sorted.slice(0, desired);
                const excess = sorted.slice(desired);

                for (const item of kept) {
                    keptActiveIds.push(Number(item.id));
                    if (!item.status) idsToNormalizeAguardando.push(Number(item.id));
                }
                for (const item of excess) {
                    idsToMarkDesfeita.push(Number(item.id));
                }
                newManualOffset[k] = 0;
            } else {
                for (const item of sorted) {
                    keptActiveIds.push(Number(item.id));
                    if (!item.status) idsToNormalizeAguardando.push(Number(item.id));
                }
                newManualOffset[k] = desired - sorted.length;
            }
        }

        if (idsToMarkDesfeita.length > 0) {
            await runInChunks(idsToMarkDesfeita, 20, async (id) => {
                await db.run("UPDATE labels SET status = 'desfeita', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [id]);
            });
        }

        if (idsToNormalizeAguardando.length > 0) {
            await runInChunks(idsToNormalizeAguardando, 20, async (id) => {
                await db.run("UPDATE labels SET status = 'aguardando', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [id]);
            });
        }

        const calibratedAt = new Date().toISOString();
        const existingBalanco = await db.get('SELECT * FROM blocagem_balanco WHERE scope = ?', ['troco']);

        if (existingBalanco) {
            await db.run(
                'UPDATE blocagem_balanco SET mode = ?, calibrated_at = ?, calibrated_by = ?, notes = ?, cofre_informado = ?, manual_offset = ?, kept_active_ids = ? WHERE scope = ?',
                [
                    'balanco',
                    calibratedAt,
                    req.user.username,
                    notes,
                    JSON.stringify(targetCofre),
                    JSON.stringify(newManualOffset),
                    JSON.stringify(keptActiveIds),
                    'troco'
                ]
            );
        } else {
            await db.run(
                'INSERT INTO blocagem_balanco (scope, mode, calibrated_at, calibrated_by, notes, cofre_informado, manual_offset, kept_active_ids) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [
                    'troco',
                    'balanco',
                    calibratedAt,
                    req.user.username,
                    notes,
                    JSON.stringify(targetCofre),
                    JSON.stringify(newManualOffset),
                    JSON.stringify(keptActiveIds)
                ]
            );
        }

        await Promise.all([
            db.run(
                'INSERT INTO blocagem_historico (action_type, details, reason, created_by_username, created_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)',
                ['balanco', JSON.stringify(targetCofre), notes || 'Balanço físico do cofre', req.user.username]
            ),
            db.run(
                'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                [req.user.id, 'balanco_cofre', 'blocagem', 1, JSON.stringify({ cofre: targetCofre, desfeitas_ajustadas: idsToMarkDesfeita.length, notes })]
            )
        ]);

        const stock = await computeTrocoStock();
        res.json({
            success: true,
            message: 'Balanço do cofre salvo com sucesso',
            sistema: stock.sistema,
            cofre: stock.cofre,
            montada: stock.montada,
            balanco: stock.balanco
        });
    } catch (error) {
        console.error('Erro ao salvar balanço da blocagem:', error);
        res.status(500).json({ error: 'Erro ao salvar balanço do cofre' });
    }
});

// POST /api/blocagem/baixa
// Dá baixa em pacotes abertos/desmanchados no cofre (por bipagem de códigos OU por quantidade)
router.post('/baixa', async (req, res) => {
    try {
        const { codes, quantities, reason } = req.body;
        const cleanReason = reason ? String(reason).trim().slice(0, 300) : 'Desmanche no cofre';

        const stock = await computeTrocoStock();
        const { validMontadas, drawerByType, manualOffset, balancoRow } = stock._internal;
        const validMontadaIdSet = new Set(validMontadas.map(l => Number(l.id)));

        const keptIdsArr = balancoRow ? safeJsonParse(balancoRow.kept_active_ids, []) : [];
        const keptSet = new Set(Array.isArray(keptIdsArr) ? keptIdsArr.map(Number) : []);
        let balancoTouched = false;

        const processedByType = emptyCounts();
        let processedCount = 0;
        const errors = [];
        const idsToMarkDesfeita = new Set();

        // Modo 1: Baixa por código / bipagem
        if (Array.isArray(codes) && codes.length > 0) {
            const uniqueInputs = [...new Set(codes.map(c => String(c || '').trim()).filter(Boolean))];

            for (const rawInput of uniqueInputs) {
                let label = null;
                if (/^\d+$/.test(rawInput)) {
                    label = await db.get('SELECT * FROM labels WHERE id = ?', [parseInt(rawInput, 10)]);
                } else {
                    label = await db.get('SELECT * FROM labels WHERE code = ?', [rawInput]);
                }

                if (!label || label.deleted_at) {
                    errors.push(`Etiqueta não encontrada: ${rawInput}`);
                    continue;
                }

                const labelId = Number(label.id);
                if (validMontadaIdSet.has(labelId)) {
                    errors.push(`Etiqueta #${labelId} está montada no evento "${label.event_name || 'Ativo'}" — desmonte primeiro.`);
                    continue;
                }

                const key = normalizeTypeKey(label.note_type);
                if (!key) {
                    errors.push(`Tipo inválido na etiqueta #${labelId}`);
                    continue;
                }

                const inCurrentDrawer = drawerByType[key].some(d => Number(d.id) === labelId && !idsToMarkDesfeita.has(Number(d.id)));
                if (inCurrentDrawer) {
                    idsToMarkDesfeita.add(labelId);
                    drawerByType[key] = drawerByType[key].filter(d => Number(d.id) !== labelId);
                    if (keptSet.delete(labelId)) balancoTouched = true;
                } else if (isDrawerStatus(label.status)) {
                    // Estava em status de gaveta porém fora da janela de 14d (sem balanço) -> baixar mesmo assim
                    idsToMarkDesfeita.add(labelId);
                    if (manualOffset[key] > 0) {
                        manualOffset[key]--;
                        balancoTouched = true;
                    }
                } else {
                    // Pacote físico com etiqueta antiga já marcada desfeita/consumida -> abater 1 do estoque do cofre desse tipo
                    if (manualOffset[key] > 0) {
                        manualOffset[key]--;
                        balancoTouched = true;
                    } else if (drawerByType[key].length > 0) {
                        const oldest = [...drawerByType[key]].sort((a, b) => getLabelActivityMs(a) - getLabelActivityMs(b))[0];
                        idsToMarkDesfeita.add(Number(oldest.id));
                        drawerByType[key] = drawerByType[key].filter(d => Number(d.id) !== Number(oldest.id));
                        if (keptSet.delete(Number(oldest.id))) balancoTouched = true;
                    } else {
                        errors.push(`Etiqueta #${labelId} já estava baixada e o cofre de ${key.replace('tipo_', '').toUpperCase()} já está zerado.`);
                        continue;
                    }
                }

                processedByType[key]++;
                processedCount++;

                await db.run(
                    'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                    [req.user.id, 'baixa_cofre', 'label', labelId, JSON.stringify({ code: label.code, note_type: label.note_type, reason: cleanReason })]
                );
            }
        }

        // Modo 2: Baixa por quantidade de pacotes por tipo
        if (quantities && typeof quantities === 'object') {
            for (const k of TYPE_KEYS) {
                const reqQty = parseInt(quantities[k], 10) || 0;
                if (reqQty <= 0) continue;

                const availableInCofre = drawerByType[k].length + (manualOffset[k] || 0);
                if (availableInCofre <= 0) {
                    errors.push(`Cofre sem saldo disponível para ${k.replace('tipo_', '').toUpperCase()}.`);
                    continue;
                }

                const effectiveQty = Math.min(reqQty, availableInCofre);
                const fromOffset = Math.min(effectiveQty, manualOffset[k] || 0);
                if (fromOffset > 0) {
                    manualOffset[k] -= fromOffset;
                    balancoTouched = true;
                }

                const fromLabels = effectiveQty - fromOffset;
                if (fromLabels > 0) {
                    const sortedOldestFirst = [...drawerByType[k]].sort((a, b) => getLabelActivityMs(a) - getLabelActivityMs(b));
                    const chosen = sortedOldestFirst.slice(0, fromLabels);
                    const chosenSet = new Set(chosen.map(c => Number(c.id)));
                    for (const id of chosenSet) {
                        idsToMarkDesfeita.add(id);
                        if (keptSet.delete(id)) balancoTouched = true;
                    }
                    drawerByType[k] = drawerByType[k].filter(d => !chosenSet.has(Number(d.id)));
                }

                processedByType[k] += effectiveQty;
                processedCount += effectiveQty;
            }
        }

        if (idsToMarkDesfeita.size > 0) {
            await runInChunks(idsToMarkDesfeita, 20, async (id) => {
                await db.run("UPDATE labels SET status = 'desfeita', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [id]);
            });
        }

        if (balancoRow && balancoTouched) {
            await db.run(
                'UPDATE blocagem_balanco SET manual_offset = ?, kept_active_ids = ? WHERE scope = ?',
                [JSON.stringify(manualOffset), JSON.stringify(Array.from(keptSet)), 'troco']
            );
        }

        if (processedCount > 0) {
            await Promise.all([
                db.run(
                    'INSERT INTO blocagem_historico (action_type, details, reason, created_by_username, created_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)',
                    ['baixa', JSON.stringify(processedByType), cleanReason, req.user.username]
                ),
                db.run(
                    'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                    [req.user.id, 'baixa_cofre_lote', 'blocagem', 1, JSON.stringify({ processedCount, processedByType, reason: cleanReason })]
                )
            ]);
        }

        const updatedStock = await computeTrocoStock();
        res.json({
            success: true,
            processedCount,
            processedByType,
            errors,
            sistema: updatedStock.sistema,
            cofre: updatedStock.cofre,
            montada: updatedStock.montada,
            balanco: updatedStock.balanco
        });
    } catch (error) {
        console.error('Erro ao registrar baixa no cofre:', error);
        res.status(500).json({ error: 'Erro ao registrar baixa no cofre' });
    }
});

// GET /api/blocagem/lookup-label?q=...
// Busca rápida de uma etiqueta (por código QR, prefixo ID+U ou ID numérico) para o scanner de Auditoria
router.get('/lookup-label', async (req, res) => {
    try {
        const raw = String(req.query.q || '').split(',')[0].trim().replace(/^#/, '');
        if (!raw) {
            return res.status(400).json({ error: 'Informe o código ou ID da etiqueta' });
        }

        let label = null;

        if (/^\d+$/.test(raw)) {
            label = await db.get('SELECT id, code, note_type, status, event_id, event_name, deleted_at, generation_datetime FROM labels WHERE id = ?', [parseInt(raw, 10)]);
        } else {
            label = await db.get('SELECT id, code, note_type, status, event_id, event_name, deleted_at, generation_datetime FROM labels WHERE code = ?', [raw]);
            if (!label && raw.toUpperCase() !== raw) {
                label = await db.get('SELECT id, code, note_type, status, event_id, event_name, deleted_at, generation_datetime FROM labels WHERE code = ?', [raw.toUpperCase()]);
            }
            if (!label) {
                const idPrefixMatch = raw.match(/^(\d+)[uU]/);
                if (idPrefixMatch) {
                    label = await db.get('SELECT id, code, note_type, status, event_id, event_name, deleted_at, generation_datetime FROM labels WHERE id = ?', [parseInt(idPrefixMatch[1], 10)]);
                }
            }
        }

        if (!label || label.deleted_at) {
            return res.status(404).json({ error: `Etiqueta "${raw}" não encontrada` });
        }

        const typeKey = normalizeTypeKey(label.note_type);
        if (!typeKey) {
            return res.status(400).json({ error: `Etiqueta #${label.id} possui tipo inválido (${label.note_type})` });
        }

        res.json({
            id: Number(label.id),
            code: label.code || String(label.id),
            note_type: label.note_type,
            type_key: typeKey,
            status: label.status || 'aguardando',
            event_name: label.event_name || null
        });
    } catch (error) {
        console.error('Erro ao buscar etiqueta para auditoria:', error);
        res.status(500).json({ error: 'Erro ao consultar etiqueta' });
    }
});

// POST /api/blocagem/auditoria
// Zera o módulo de Blocagem, contabiliza somente as etiquetas lidas pelo usuário e muda todas as demais não lidas para 'consumida'
router.post('/auditoria', async (req, res) => {
    try {
        const { label_ids, codes, keep_mounted, notes } = req.body || {};
        if (!Array.isArray(label_ids) && !Array.isArray(codes)) {
            return res.status(400).json({ error: 'Envie a lista de etiquetas lidas (label_ids ou codes)' });
        }

        const preserveMounted = Boolean(keep_mounted);
        const cleanNotes = notes ? String(notes).trim().slice(0, 300) : 'Auditoria por leitura de etiquetas';

        // Carregar projeção leve de todas as etiquetas para garantir que 100% das não lidas virem 'consumida'
        const snap = await db.db.collection('labels')
            .select('_numericId', 'code', 'note_type', 'status', 'event_id', 'event_name', 'deleted_at')
            .get();

        const byId = new Map();
        const byCodeLower = new Map();
        const rawMontadaCandidates = [];

        for (const docSnap of snap.docs) {
            const data = docSnap.data() || {};
            if (data.deleted_at !== null && data.deleted_at !== undefined) continue;

            const rawId = data._numericId !== undefined && data._numericId !== null ? data._numericId : data.id;
            const numId = Number(rawId);
            if (!Number.isFinite(numId) || numId <= 0) continue;

            const item = { ref: docSnap.ref, id: numId, data };
            byId.set(numId, item);
            if (data.code) {
                byCodeLower.set(String(data.code).trim().toLowerCase(), item);
            }

            const st = data.status ? String(data.status).toLowerCase().trim() : '';
            if (st === 'montada') {
                rawMontadaCandidates.push({
                    id: numId,
                    note_type: data.note_type,
                    status: 'montada',
                    event_id: data.event_id || null,
                    event_name: data.event_name || null
                });
            }
        }

        const auditedIdSet = new Set();
        const notFoundInputs = [];

        if (Array.isArray(label_ids)) {
            for (const rawId of label_ids) {
                const numId = Number(rawId);
                if (Number.isFinite(numId) && byId.has(numId)) {
                    auditedIdSet.add(numId);
                } else if (rawId !== null && rawId !== undefined && String(rawId).trim() !== '') {
                    notFoundInputs.push(String(rawId));
                }
            }
        }

        if (Array.isArray(codes)) {
            for (const rawEntry of codes) {
                const q = String(rawEntry || '').split(',')[0].trim().replace(/^#/, '');
                if (!q) continue;

                let matched = byCodeLower.get(q.toLowerCase()) || null;
                if (!matched && /^\d+$/.test(q)) {
                    matched = byId.get(parseInt(q, 10)) || null;
                }
                if (!matched) {
                    const idPrefixMatch = q.match(/^(\d+)[uU]/);
                    if (idPrefixMatch) {
                        matched = byId.get(parseInt(idPrefixMatch[1], 10)) || null;
                    }
                }

                if (matched) {
                    auditedIdSet.add(matched.id);
                } else {
                    notFoundInputs.push(q);
                }
            }
        }

        const preservedMontadaIdSet = new Set();
        if (preserveMounted && rawMontadaCandidates.length > 0) {
            const { validMontadas } = await filterValidMontadaAndDrawer(rawMontadaCandidates);
            for (const m of validMontadas) {
                const mId = Number(m.id);
                if (!auditedIdSet.has(mId) && byId.has(mId)) {
                    preservedMontadaIdSet.add(mId);
                }
            }
        }

        const auditedByType = emptyCounts();
        const batchUpdates = [];
        let auditedCount = 0;
        let consumedCount = 0;

        for (const item of byId.values()) {
            if (auditedIdSet.has(item.id)) {
                const key = normalizeTypeKey(item.data.note_type);
                if (key) auditedByType[key]++;
                auditedCount++;

                batchUpdates.push({
                    ref: item.ref,
                    data: {
                        status: 'em reutilizacao',
                        event_id: null,
                        event_name: null,
                        updated_at: FieldValue.serverTimestamp()
                    }
                });
            } else if (preservedMontadaIdSet.has(item.id)) {
                // Preservar etiqueta que está efetivamente Em Montagem na rua quando solicitado
                continue;
            } else {
                const currentStatus = item.data.status ? String(item.data.status).toLowerCase().trim() : '';
                if (currentStatus !== 'consumida' || item.data.event_id || item.data.event_name) {
                    if (currentStatus !== 'consumida') consumedCount++;
                    batchUpdates.push({
                        ref: item.ref,
                        data: {
                            status: 'consumida',
                            event_id: null,
                            event_name: null,
                            updated_at: FieldValue.serverTimestamp()
                        }
                    });
                }
            }
        }

        await commitBatchUpdates(batchUpdates);

        const calibratedAt = new Date().toISOString();
        const zeroOffsets = emptyCounts();
        const keptActiveIds = [...auditedIdSet, ...preservedMontadaIdSet];
        const existingBalanco = await db.get('SELECT * FROM blocagem_balanco WHERE scope = ?', ['troco']);

        if (existingBalanco) {
            await db.run(
                'UPDATE blocagem_balanco SET mode = ?, calibrated_at = ?, calibrated_by = ?, notes = ?, cofre_informado = ?, manual_offset = ?, kept_active_ids = ? WHERE scope = ?',
                [
                    'auditoria',
                    calibratedAt,
                    req.user.username,
                    cleanNotes,
                    JSON.stringify(auditedByType),
                    JSON.stringify(zeroOffsets),
                    JSON.stringify(keptActiveIds),
                    'troco'
                ]
            );
        } else {
            await db.run(
                'INSERT INTO blocagem_balanco (scope, mode, calibrated_at, calibrated_by, notes, cofre_informado, manual_offset, kept_active_ids) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [
                    'troco',
                    'auditoria',
                    calibratedAt,
                    req.user.username,
                    cleanNotes,
                    JSON.stringify(auditedByType),
                    JSON.stringify(zeroOffsets),
                    JSON.stringify(keptActiveIds)
                ]
            );
        }

        const currentMonth = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 7);
        await Promise.all([
            db.run(
                'INSERT INTO blocagem_historico (action_type, details, reason, created_by_username, created_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)',
                [
                    'auditoria',
                    JSON.stringify({
                        auditedCount,
                        consumedCount,
                        preservedMontadaCount: preservedMontadaIdSet.size,
                        byType: auditedByType
                    }),
                    cleanNotes,
                    req.user.username
                ]
            ),
            db.run(
                'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                [
                    req.user.id,
                    'auditoria_blocagem',
                    'blocagem',
                    1,
                    JSON.stringify({
                        auditedCount,
                        consumedCount,
                        preservedMontadaCount: preservedMontadaIdSet.size,
                        auditedByType,
                        keep_mounted: preserveMounted,
                        notes: cleanNotes
                    })
                ]
            ),
            db.invalidateCache(`blocagem_status_${currentMonth}`)
        ]);

        const stock = await computeTrocoStock();
        res.json({
            success: true,
            message: 'Auditoria da blocagem concluída com sucesso',
            auditedCount,
            consumedCount,
            preservedMontadaCount: preservedMontadaIdSet.size,
            auditedByType,
            warnings: notFoundInputs,
            sistema: stock.sistema,
            cofre: stock.cofre,
            montada: stock.montada,
            balanco: stock.balanco
        });
    } catch (error) {
        console.error('Erro ao realizar auditoria da blocagem:', error);
        res.status(500).json({ error: 'Erro ao realizar auditoria da blocagem' });
    }
});

// GET /api/blocagem/historico
// Lista os últimos balanços e baixas manuais do cofre
router.get('/historico', async (req, res) => {
    try {
        const rows = await db.all('SELECT * FROM blocagem_historico ORDER BY id DESC LIMIT 15');
        res.json(rows || []);
    } catch (error) {
        console.error('Erro ao buscar histórico de blocagem:', error);
        res.status(500).json({ error: 'Erro ao buscar histórico de blocagem' });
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

        const uniqueByMonth = new Map();
        for (const item of previsoes) {
            uniqueByMonth.set(item.month, item);
        }

        for (const item of uniqueByMonth.values()) {
            const { month, tipo_2, tipo_5, tipo_10, tipo_bloco, tipo_moedas, tipo_moedas_miudas } = item;

            const existing = await db.get(
                'SELECT * FROM blocagem_previsoes WHERE month = ?',
                [month]
            );

            if (existing) {
                await db.run(
                    `UPDATE blocagem_previsoes SET tipo_2 = ?, tipo_5 = ?, tipo_10 = ?, tipo_bloco = ?, tipo_moedas = ?, tipo_moedas_miudas = ?, uploaded_at = CURRENT_TIMESTAMP, uploaded_by = ? WHERE month = ?`,
                    [tipo_2 || 0, tipo_5 || 0, tipo_10 || 0, tipo_bloco || 0, tipo_moedas || 0, tipo_moedas_miudas || 0, req.user.username, month]
                );
            } else {
                await db.run(
                    `INSERT INTO blocagem_previsoes (month, tipo_2, tipo_5, tipo_10, tipo_bloco, tipo_moedas, tipo_moedas_miudas, uploaded_at, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)`,
                    [month, tipo_2 || 0, tipo_5 || 0, tipo_10 || 0, tipo_bloco || 0, tipo_moedas || 0, tipo_moedas_miudas || 0, req.user.username]
                );
            }
            await db.invalidateCache(`blocagem_status_${month}`);
        }

        res.json({ success: true, message: 'Previsão salva com sucesso' });
    } catch (error) {
        console.error('Erro ao salvar previsão:', error);
        res.status(500).json({ error: 'Erro ao salvar previsão' });
    }
});

module.exports = router;
