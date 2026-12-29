const express = require('express');
const router = express.Router();
const { FieldValue } = require('firebase-admin/firestore');
const db = require('../database');
const auth = require('../auth');

// Todas as rotas de auditoria requerem usuário autenticado
router.use(auth.authMiddleware.bind(auth));

const NOTE_TYPES_META = {
    '2':             { type: '2',             key: 'tipo_2',             label: 'Tipo 2',        unitValue: 200 },
    '5':             { type: '5',             key: 'tipo_5',             label: 'Tipo 5',        unitValue: 300 },
    '10':            { type: '10',            key: 'tipo_10',            label: 'Tipo 10',       unitValue: 300 },
    'bloco':         { type: 'bloco',         key: 'tipo_bloco',         label: 'Bloco',         unitValue: 250 },
    'moedas':        { type: 'moedas',        key: 'tipo_moedas',        label: 'Moedas',        unitValue: 50  },
    'moedas_miudas': { type: 'moedas_miudas', key: 'tipo_moedas_miudas', label: 'Moedas Miúdas', unitValue: 10  }
};

const ORDERED_TYPES = ['2', '5', '10', 'bloco', 'moedas', 'moedas_miudas'];
const COFRE_DEFAULT_MAX_IDLE_DAYS = 14;

function round2(val) {
    return Math.round((Number(val) || 0) * 100) / 100;
}

function normalizeNoteType(raw) {
    const t = String(raw || '').toLowerCase().trim();
    if (t === '2' || t === 'tipo_2') return '2';
    if (t === '5' || t === 'tipo_5') return '5';
    if (t === '10' || t === 'tipo_10') return '10';
    if (t === 'bloco' || t === 'tipo_bloco') return 'bloco';
    if (t === 'moedas' || t === 'moeda' || t === 'tipo_moedas') return 'moedas';
    if (t === 'moedas_miudas' || t === 'moedas miudas' || t === 'moedas miúdas' || t === 'tipo_moedas_miudas') {
        return 'moedas_miudas';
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
    if (typeof val.toDate === 'function') return val.toDate().getTime();
    const s = String(val).trim();
    if (!s) return 0;
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s)) {
        const ms = new Date(`${s}-03:00`).getTime();
        return Number.isNaN(ms) ? 0 : ms;
    }
    const ms = new Date(s).getTime();
    return Number.isNaN(ms) ? 0 : ms;
}

function toIsoOrNull(val) {
    if (!val) return null;
    if (typeof val === 'string') return val;
    if (typeof val.toDate === 'function') return val.toDate().toISOString();
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function toBrtDateStr(val) {
    if (!val) return null;
    const s = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s)) return s.slice(0, 10);
    const d = (val && typeof val.toDate === 'function') ? val.toDate() : new Date(s);
    if (Number.isNaN(d.getTime())) return null;
    return new Date(d.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function getLabelActivityMs(row) {
    return Math.max(
        parseDateMs(row.updated_at),
        parseDateMs(row.generation_datetime),
        parseDateMs(row.created_at)
    );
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

function emptyByTypeStats() {
    const map = {};
    for (const t of ORDERED_TYPES) {
        const meta = NOTE_TYPES_META[t];
        map[t] = {
            type: t,
            key: meta.key,
            label: meta.label,
            unit_value: meta.unitValue,
            count: 0,
            value: 0
        };
    }
    return map;
}

/**
 * Carrega todas as etiquetas não deletadas em uma única projeção leve do Firestore
 * e classifica exatamente quais estão previstas no Cofre, quais estão Em Montagem na Rua e o catálogo completo.
 */
async function loadVaultLabelsSnapshot() {
    const [labelsSnap, balancoRow] = await Promise.all([
        db.db.collection('labels')
            .select('_numericId', 'code', 'note_type', 'status', 'event_id', 'event_name', 'deleted_at', 'generation_datetime', 'updated_at', 'created_at')
            .get(),
        db.get('SELECT * FROM blocagem_balanco WHERE scope = ?', ['troco']).catch(() => null)
    ]);

    const allById = new Map();
    const allByCodeLower = new Map();
    const rawMontadas = [];
    const drawerCandidates = [];

    for (const docSnap of labelsSnap.docs) {
        const raw = docSnap.data() || {};
        if (raw.deleted_at !== null && raw.deleted_at !== undefined) continue;

        const rawId = raw._numericId !== undefined && raw._numericId !== null ? raw._numericId : raw.id;
        const numId = Number(rawId);
        if (!Number.isFinite(numId) || numId <= 0) continue;

        const normType = normalizeNoteType(raw.note_type);
        if (!normType) continue;

        const meta = NOTE_TYPES_META[normType];
        const statusClean = raw.status ? String(raw.status).toLowerCase().trim() : 'aguardando';

        const item = {
            id: numId,
            code: raw.code ? String(raw.code).trim() : String(numId),
            note_type: normType,
            unit_value: meta.unitValue,
            status: statusClean || 'aguardando',
            event_id: raw.event_id || null,
            event_name: raw.event_name || null,
            generation_datetime: toIsoOrNull(raw.generation_datetime) || (raw.generation_datetime ? String(raw.generation_datetime) : null),
            updated_at: toIsoOrNull(raw.updated_at),
            created_at: toIsoOrNull(raw.created_at),
            _ref: docSnap.ref
        };

        allById.set(numId, item);
        if (item.code) {
            allByCodeLower.set(item.code.toLowerCase(), item);
        }

        if (statusClean === 'consumida' || statusClean === 'desfeita') {
            continue;
        }
        if (statusClean === 'montada') {
            rawMontadas.push(item);
        } else if (isDrawerStatus(raw.status)) {
            drawerCandidates.push(item);
        }
    }

    // Verificar quais etiquetas 'montada' pertencem a eventos já finalizados na desmontagem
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
    for (const item of rawMontadas) {
        const isFinalized = item.event_id
            ? finalizedEventIds.has(item.event_id)
            : (item.event_name && finalizedLegacyNames.has(String(item.event_name).trim().toLowerCase()));
        if (!isFinalized) {
            validMontadas.push(item);
        }
    }

    // Determinar as etiquetas efetivamente previstas no Cofre (mesma regra de estoque do Cofre da Blocagem)
    const expectedCofreLabels = [];
    const isCalibratedByAudit = Boolean(balancoRow && balancoRow.calibrated_at && balancoRow.mode === 'auditoria');

    if (isCalibratedByAudit) {
        for (const item of drawerCandidates) {
            expectedCofreLabels.push(item);
        }
    } else {
        const nowMs = Date.now();
        const maxIdleMs = COFRE_DEFAULT_MAX_IDLE_DAYS * 24 * 60 * 60 * 1000;
        for (const item of drawerCandidates) {
            const actMs = getLabelActivityMs(item);
            if (actMs > 0 && (nowMs - actMs) <= maxIdleMs) {
                expectedCofreLabels.push(item);
            }
        }
    }

    // Ordenar previsões por ordem de tipo e ID crescente
    const typeOrderIdx = (t) => ORDERED_TYPES.indexOf(t);
    expectedCofreLabels.sort((a, b) => (typeOrderIdx(a.note_type) - typeOrderIdx(b.note_type)) || (a.id - b.id));
    validMontadas.sort((a, b) => (typeOrderIdx(a.note_type) - typeOrderIdx(b.note_type)) || (a.id - b.id));

    const cofreByType = emptyByTypeStats();
    let cofreTotalValue = 0;
    for (const l of expectedCofreLabels) {
        cofreByType[l.note_type].count++;
        cofreByType[l.note_type].value += l.unit_value;
        cofreTotalValue += l.unit_value;
    }

    const montadaByType = emptyByTypeStats();
    let montadaTotalValue = 0;
    const activeEventsMap = new Map();
    for (const l of validMontadas) {
        montadaByType[l.note_type].count++;
        montadaByType[l.note_type].value += l.unit_value;
        montadaTotalValue += l.unit_value;
        const evKey = l.event_id || (l.event_name ? `name:${l.event_name}` : 'sem_evento');
        if (!activeEventsMap.has(evKey)) {
            activeEventsMap.set(evKey, {
                event_name: l.event_name || 'Evento em Montagem',
                labels_count: 0,
                labels_value: 0
            });
        }
        const evEntry = activeEventsMap.get(evKey);
        evEntry.labels_count++;
        evEntry.labels_value += l.unit_value;
    }

    return {
        allById,
        allByCodeLower,
        expectedCofreLabels,
        validMontadas,
        cofreSummary: {
            total_count: expectedCofreLabels.length,
            total_value: round2(cofreTotalValue),
            by_type: cofreByType,
            calibration: isCalibratedByAudit
                ? {
                    mode: 'auditoria',
                    calibrated_at: balancoRow.calibrated_at,
                    calibrated_by: balancoRow.calibrated_by || null
                }
                : { mode: 'giro_14d', calibrated_at: null, calibrated_by: null }
        },
        streetSummary: {
            total_count: validMontadas.length,
            total_value: round2(montadaTotalValue),
            by_type: montadaByType,
            active_events_count: activeEventsMap.size,
            active_events: Array.from(activeEventsMap.values())
        },
        balancoRow
    };
}

/**
 * Calcula opcionalmente o saldo contábil do Extrato Financeiro + Previsão Mensal de Blocagem
 * para oferecer referências complementares ao auditor.
 */
async function loadFinancialReferences(currentMonth) {
    let previsaoMensal = {
        month: currentMonth,
        has_forecast: false,
        total_count: 0,
        total_value: 0,
        by_type: emptyByTypeStats()
    };

    let extratoSnapshot = {
        available: false,
        saldo_acumulado: 0,
        em_rua_liquido: 0,
        saldo_liquido_cofre: 0
    };

    try {
        const [previsaoRow, extratoRows, assembliesSnap, disassembliesSnap] = await Promise.all([
            db.get('SELECT * FROM blocagem_previsoes WHERE month = ?', [currentMonth]).catch(() => null),
            db.all('SELECT type, amount, status FROM extrato_financeiro').catch(() => []),
            db.db.collection('assemblies').select('event_id', 'event_name', 'total_value', 'status', 'box_data').get().catch(() => null),
            db.db.collection('disassemblies').select('event_id', 'event_name', 'total_value', 'is_total', 'justification', 'status').get().catch(() => null)
        ]);

        if (previsaoRow) {
            let pCount = 0;
            let pVal = 0;
            const pByType = emptyByTypeStats();
            for (const t of ORDERED_TYPES) {
                const meta = NOTE_TYPES_META[t];
                const qty = Number(previsaoRow[meta.key]) || 0;
                const val = qty * meta.unitValue;
                pByType[t].count = qty;
                pByType[t].value = val;
                pCount += qty;
                pVal += val;
            }
            previsaoMensal = {
                month: currentMonth,
                has_forecast: pCount > 0,
                total_count: pCount,
                total_value: round2(pVal),
                by_type: pByType,
                uploaded_at: previsaoRow.uploaded_at || null,
                uploaded_by: previsaoRow.uploaded_by || null
            };
        }

        if (assembliesSnap && disassembliesSnap) {
            let entradas = 0;
            let saidas = 0;
            for (const tx of (extratoRows || [])) {
                if (!tx || tx.status === 'negado' || tx.status === 'pendente') continue;
                const amt = parseFloat(tx.amount) || 0;
                if (tx.type === 'entrada') entradas += amt;
                else if (tx.type === 'saida') saidas += amt;
            }

            const eventMap = new Map();
            const getEvKey = (r) => r.event_id ? `id:${r.event_id}` : `name:${String(r.event_name || 'Sem Nome').trim().toLowerCase()}`;

            assembliesSnap.docs.forEach(doc => {
                const m = doc.data() || {};
                if (m.status === 'cancelado' || m.status === 'parcial' || m.status === 'aguardando') return;
                let val = parseFloat(m.total_value);
                if (!(val > 0) && m.box_data) {
                    try {
                        const bd = typeof m.box_data === 'string' ? JSON.parse(m.box_data) : m.box_data;
                        if (Array.isArray(bd)) val = bd.reduce((acc, b) => acc + (parseFloat(b.subtotal) || 0), 0);
                    } catch (e) { val = 0; }
                }
                const k = getEvKey(m);
                if (!eventMap.has(k)) eventMap.set(k, { montado: 0, desmontado: 0, finalized: false });
                eventMap.get(k).montado += (val || 0);
            });

            disassembliesSnap.docs.forEach(doc => {
                const d = doc.data() || {};
                if (d.status === 'cancelado' || d.status === 'parcial') return;
                const k = getEvKey(d);
                if (!eventMap.has(k)) eventMap.set(k, { montado: 0, desmontado: 0, finalized: false });
                const entry = eventMap.get(k);
                entry.desmontado += (parseFloat(d.total_value) || 0);
                if (d.is_total == 1 || d.is_total === true || (d.justification && String(d.justification).trim() !== '')) {
                    entry.finalized = true;
                }
            });

            let saldoFluxoFinalizado = 0;
            let emRuaLiquido = 0;
            for (const ev of eventMap.values()) {
                const isOrphan = ev.montado === 0 && ev.desmontado > 0;
                const isDone = ev.finalized || (ev.montado > 0 && ev.desmontado >= ev.montado);
                if (isOrphan) continue;
                if (isDone) {
                    saldoFluxoFinalizado += (ev.desmontado - ev.montado);
                } else if (ev.montado > 0) {
                    emRuaLiquido += Math.max(0, ev.montado - ev.desmontado);
                }
            }

            const saldoAcumulado = round2(saldoFluxoFinalizado + entradas - saidas);
            const saldoLiquidoCofre = round2(saldoAcumulado - emRuaLiquido);

            extratoSnapshot = {
                available: true,
                saldo_acumulado: saldoAcumulado,
                em_rua_liquido: round2(emRuaLiquido),
                saldo_liquido_cofre: saldoLiquidoCofre
            };
        }
    } catch (e) {
        console.warn('Aviso ao carregar referências financeiras complementares para auditoria:', e.message);
    }

    return { previsaoMensal, extratoSnapshot };
}

// GET /api/auditoria/context
// Retorna fotografia atual do Cofre, etiquetas previstas, etiquetas na rua, sugestões de responsáveis e última auditoria
router.get('/context', async (req, res) => {
    try {
        const currentMonth = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 7);

        const [vaultSnap, finRefs, usersList, managersList, lastAuditSnap] = await Promise.all([
            loadVaultLabelsSnapshot(),
            loadFinancialReferences(currentMonth),
            db.all('SELECT id, username FROM users').catch(() => []),
            db.all('SELECT id, name FROM managers').catch(() => []),
            db.db.collection('cofre_auditorias')
                .orderBy('created_at', 'desc')
                .limit(1)
                .select('_numericId', 'protocol', 'responsible_name', 'created_by_username', 'created_at', 'expected_value', 'physical_total_value', 'divergence_value', 'status_result', 'lost_labels_count', 'scanned_valid_count')
                .get()
                .catch(() => null)
        ]);

        const suggestionsSet = new Set();
        if (req.user && req.user.username) suggestionsSet.add(String(req.user.username).toUpperCase());
        (usersList || []).forEach(u => { if (u && u.username) suggestionsSet.add(String(u.username).toUpperCase()); });
        (managersList || []).forEach(m => { if (m && m.name) suggestionsSet.add(String(m.name).toUpperCase()); });

        let lastAudit = null;
        if (lastAuditSnap && !lastAuditSnap.empty) {
            const doc = lastAuditSnap.docs[0];
            const d = doc.data() || {};
            lastAudit = {
                id: d._numericId || doc.id,
                protocol: d.protocol || `AUD-${String(d._numericId || 1).padStart(4, '0')}`,
                responsible_name: d.responsible_name || d.created_by_username || '-',
                created_at: toIsoOrNull(d.created_at) || d.created_at,
                expected_value: d.expected_value || 0,
                physical_total_value: d.physical_total_value || 0,
                divergence_value: d.divergence_value || 0,
                status_result: d.status_result || 'conforme',
                lost_labels_count: d.lost_labels_count || 0,
                scanned_valid_count: d.scanned_valid_count || 0
            };
        }

        // Enviar etiquetas previstas no cofre sem o ponteiro interno _ref
        const expectedCofreClean = vaultSnap.expectedCofreLabels.map(l => ({
            id: l.id,
            code: l.code,
            note_type: l.note_type,
            unit_value: l.unit_value,
            status: l.status,
            event_name: l.event_name,
            generation_datetime: l.generation_datetime,
            updated_at: l.updated_at
        }));

        // Enviar catálogo compacto completo (todas as etiquetas não deletadas) para leitura O(1) em 0ms com voz instantânea!
        const catalogCompact = [];
        for (const l of vaultSnap.allById.values()) {
            catalogCompact.push({
                id: l.id,
                code: l.code,
                note_type: l.note_type,
                status: l.status,
                event_name: l.event_name,
                in_cofre_expected: false
            });
        }
        const expectedIdSet = new Set(expectedCofreClean.map(l => l.id));
        const montadaIdSet = new Set(vaultSnap.validMontadas.map(l => l.id));
        for (const c of catalogCompact) {
            if (expectedIdSet.has(c.id)) c.in_cofre_expected = true;
            if (montadaIdSet.has(c.id)) c.is_valid_montada = true;
        }

        res.json({
            cofre_expected: {
                ...vaultSnap.cofreSummary,
                labels: expectedCofreClean
            },
            street_mounted: vaultSnap.streetSummary,
            previsao_blocagem: finRefs.previsaoMensal,
            extrato_snapshot: finRefs.extratoSnapshot,
            responsibles_suggestions: Array.from(suggestionsSet).sort(),
            last_audit: lastAudit,
            catalog: catalogCompact
        });
    } catch (error) {
        console.error('Erro ao carregar contexto da auditoria:', error);
        res.status(500).json({ error: 'Erro ao carregar contexto da auditoria do cofre' });
    }
});

// GET /api/auditoria/lookup-label?q=...
// Fallback rápido para etiquetas recém-impressas após abertura da tela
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

        const normType = normalizeNoteType(label.note_type);
        if (!normType) {
            return res.status(400).json({ error: `Etiqueta #${label.id} possui tipo inválido` });
        }

        res.json({
            id: Number(label.id),
            code: label.code || String(label.id),
            note_type: normType,
            unit_value: NOTE_TYPES_META[normType].unitValue,
            status: label.status ? String(label.status).toLowerCase().trim() : 'aguardando',
            event_name: label.event_name || null
        });
    } catch (error) {
        console.error('Erro ao consultar etiqueta na auditoria:', error);
        res.status(500).json({ error: 'Erro ao consultar etiqueta' });
    }
});

// POST /api/auditoria
// Processa, gera e salva permanentemente o Relatório Oficial de Auditoria do Cofre
router.post('/', async (req, res) => {
    try {
        const {
            responsible_name,
            started_at,
            scanned_items,
            unlabeled_items,
            reference_mode,
            additional_expected_value,
            custom_expected_value,
            invalid_attempts,
            notes,
            sync_cofre_stock
        } = req.body || {};

        const cleanResponsible = String(responsible_name || '').trim().slice(0, 120);
        if (!cleanResponsible) {
            return res.status(400).json({ error: 'Informe o Responsável pela Auditoria.' });
        }

        const rawScanned = Array.isArray(scanned_items) ? scanned_items : [];
        const rawUnlabeled = Array.isArray(unlabeled_items) ? unlabeled_items : [];
        const cleanNotes = notes ? String(notes).trim().slice(0, 1000) : '';
        const shouldSyncStock = Boolean(sync_cofre_stock);

        const currentMonth = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 7);
        const [vaultSnap, finRefs] = await Promise.all([
            loadVaultLabelsSnapshot(),
            loadFinancialReferences(currentMonth)
        ]);

        const expectedCofreIdSet = new Set(vaultSnap.expectedCofreLabels.map(l => l.id));
        const validMontadaIdSet = new Set(vaultSnap.validMontadas.map(l => l.id));

        // 1. Processar etiquetas bipadas (deduplicadas por ID)
        const scannedIdSet = new Set();
        const validLabels = [];
        let scannedInCofreCount = 0;
        let scannedInCofreValue = 0;
        let scannedRecoveredCount = 0;
        let scannedRecoveredValue = 0;
        let scannedFromStreetCount = 0;
        let scannedFromStreetValue = 0;

        for (const entry of rawScanned) {
            const rawId = (entry && typeof entry === 'object') ? entry.id : entry;
            const rawCode = (entry && typeof entry === 'object' && entry.code) ? String(entry.code).trim() : '';
            const scannedAt = (entry && typeof entry === 'object' && entry.scanned_at) ? String(entry.scanned_at).slice(0, 40) : null;

            let matched = null;
            const numId = Number(rawId);
            if (Number.isFinite(numId) && vaultSnap.allById.has(numId)) {
                matched = vaultSnap.allById.get(numId);
            } else if (rawCode) {
                matched = vaultSnap.allByCodeLower.get(rawCode.toLowerCase()) || null;
            }

            if (!matched || scannedIdSet.has(matched.id)) continue;
            scannedIdSet.add(matched.id);

            let originClass = 'cofre';
            if (expectedCofreIdSet.has(matched.id)) {
                originClass = 'cofre';
                scannedInCofreCount++;
                scannedInCofreValue += matched.unit_value;
            } else if (validMontadaIdSet.has(matched.id)) {
                originClass = 'montada_rua';
                scannedFromStreetCount++;
                scannedFromStreetValue += matched.unit_value;
            } else {
                originClass = 'recuperada';
                scannedRecoveredCount++;
                scannedRecoveredValue += matched.unit_value;
            }

            validLabels.push({
                id: matched.id,
                code: matched.code,
                note_type: matched.note_type,
                value: matched.unit_value,
                prev_status: matched.status,
                prev_event_name: matched.event_name || null,
                origin_class: originClass,
                scanned_at: scannedAt
            });
        }

        const scannedValidCount = validLabels.length;
        const scannedValidValue = round2(validLabels.reduce((acc, l) => acc + l.value, 0));

        // 2. Identificar Etiquetas que se Perderam (estavam previstas ativas no Cofre e NÃO foram lidas)
        const lostLabels = [];
        for (const exp of vaultSnap.expectedCofreLabels) {
            if (!scannedIdSet.has(exp.id)) {
                lostLabels.push({
                    id: exp.id,
                    code: exp.code,
                    note_type: exp.note_type,
                    value: exp.unit_value,
                    prev_status: exp.status,
                    prev_event_name: exp.event_name || null,
                    generation_datetime: exp.generation_datetime || null,
                    updated_at: exp.updated_at || null
                });
            }
        }

        const lostLabelsCount = lostLabels.length;
        const lostLabelsValue = round2(lostLabels.reduce((acc, l) => acc + l.value, 0));

        // 3. Processar Valores Sem Etiqueta (Tipo + Quantidade)
        const sanitizedUnlabeled = [];
        let unlabeledTotalUnits = 0;
        let unlabeledValue = 0;

        for (const item of rawUnlabeled) {
            if (!item || typeof item !== 'object') continue;
            const qty = Math.floor(Number(item.quantity) || 0);
            const unitVal = round2(parseFloat(item.unit_value) || 0);
            if (qty <= 0 || unitVal <= 0) continue;

            const normBlockType = item.note_type ? normalizeNoteType(item.note_type) : null;
            const category = ['pacote', 'cedula', 'moeda', 'outro'].includes(item.category)
                ? item.category
                : (normBlockType ? 'pacote' : 'outro');
            const label = String(item.label || (normBlockType ? NOTE_TYPES_META[normBlockType].label : 'Valor Sem Etiqueta')).trim().slice(0, 100);
            const typeKey = String(item.type_key || `${category}_${label}`).trim().slice(0, 60);
            const subtotal = round2(qty * unitVal);

            sanitizedUnlabeled.push({
                type_key: typeKey,
                category,
                label,
                note_type: category === 'pacote' ? normBlockType : null,
                unit_value: unitVal,
                quantity: qty,
                subtotal
            });
            unlabeledTotalUnits += qty;
            unlabeledValue += subtotal;
        }
        unlabeledValue = round2(unlabeledValue);

        // 4. Montar Matriz Comparativa por Tipo (6 tipos de blocos + resumo de cédulas/moedas soltas)
        const typeBreakdown = {};
        for (const t of ORDERED_TYPES) {
            const meta = NOTE_TYPES_META[t];
            const expStat = vaultSnap.cofreSummary.by_type[t] || { count: 0, value: 0 };
            typeBreakdown[t] = {
                type: t,
                label: meta.label,
                unit_value: meta.unitValue,
                expected_qty: expStat.count,
                expected_value: round2(expStat.value),
                valid_scanned_qty: 0,
                valid_scanned_value: 0,
                scanned_in_cofre_qty: 0,
                scanned_recovered_qty: 0,
                lost_qty: 0,
                lost_value: 0,
                unlabeled_pacote_qty: 0,
                unlabeled_pacote_value: 0,
                physical_total_qty: 0,
                physical_total_value: 0,
                divergence_qty: 0,
                divergence_value: 0
            };
        }

        for (const l of validLabels) {
            const row = typeBreakdown[l.note_type];
            if (!row) continue;
            row.valid_scanned_qty++;
            row.valid_scanned_value = round2(row.valid_scanned_value + l.value);
            if (l.origin_class === 'cofre') row.scanned_in_cofre_qty++;
            else row.scanned_recovered_qty++;
        }

        for (const l of lostLabels) {
            const row = typeBreakdown[l.note_type];
            if (!row) continue;
            row.lost_qty++;
            row.lost_value = round2(row.lost_value + l.value);
        }

        let unlabeledLooseValue = 0;
        let unlabeledLooseUnits = 0;
        let unlabeledPackagesValue = 0;
        let unlabeledPackagesUnits = 0;

        for (const u of sanitizedUnlabeled) {
            if (u.category === 'pacote' && u.note_type && typeBreakdown[u.note_type]) {
                const row = typeBreakdown[u.note_type];
                row.unlabeled_pacote_qty += u.quantity;
                row.unlabeled_pacote_value = round2(row.unlabeled_pacote_value + u.subtotal);
                unlabeledPackagesUnits += u.quantity;
                unlabeledPackagesValue = round2(unlabeledPackagesValue + u.subtotal);
            } else {
                unlabeledLooseUnits += u.quantity;
                unlabeledLooseValue = round2(unlabeledLooseValue + u.subtotal);
            }
        }

        for (const t of ORDERED_TYPES) {
            const row = typeBreakdown[t];
            row.physical_total_qty = row.valid_scanned_qty + row.unlabeled_pacote_qty;
            row.physical_total_value = round2(row.valid_scanned_value + row.unlabeled_pacote_value);
            row.divergence_qty = row.physical_total_qty - row.expected_qty;
            row.divergence_value = round2(row.physical_total_value - row.expected_value);
        }

        // 5. Determinar Valor Previsto de Referência e Divergência Final
        const expectedLabelsCount = vaultSnap.cofreSummary.total_count;
        const expectedLabelsValue = vaultSnap.cofreSummary.total_value;
        const addExpected = Math.max(0, round2(parseFloat(additional_expected_value) || 0));

        const allowedModes = ['estoque_cofre', 'extrato_liquido', 'previsao_blocagem', 'personalizado'];
        const refMode = allowedModes.includes(reference_mode) ? reference_mode : 'estoque_cofre';

        let baseExpectedValue = expectedLabelsValue;
        let referenceLabel = 'Estoque Ativo do Cofre (Etiquetas no Sistema)';

        if (refMode === 'extrato_liquido' && finRefs.extratoSnapshot.available) {
            baseExpectedValue = finRefs.extratoSnapshot.saldo_liquido_cofre;
            referenceLabel = 'Saldo Líquido do Extrato Financeiro (Extrato − Em Rua)';
        } else if (refMode === 'previsao_blocagem' && finRefs.previsaoMensal.has_forecast) {
            baseExpectedValue = finRefs.previsaoMensal.total_value;
            referenceLabel = `Meta Mensal de Blocagem (${currentMonth})`;
        } else if (refMode === 'personalizado') {
            baseExpectedValue = Math.max(0, round2(parseFloat(custom_expected_value) || 0));
            referenceLabel = 'Valor Previsto Informado Manualmente';
        }

        const expectedTotalValue = refMode === 'personalizado'
            ? baseExpectedValue
            : round2(baseExpectedValue + addExpected);

        if (addExpected > 0 && refMode !== 'personalizado') {
            referenceLabel += ` + Fundo Adicional (${addExpected.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })})`;
        }

        const physicalTotalValue = round2(scannedValidValue + unlabeledValue);
        const divergenceValue = round2(physicalTotalValue - expectedTotalValue);
        const labelsOnlyDivergenceValue = round2(scannedValidValue - expectedLabelsValue);

        let statusResult = 'conforme';
        if (divergenceValue < -0.009) statusResult = 'falta';
        else if (divergenceValue > 0.009) statusResult = 'sobra';

        // 6. Opcional: Sincronizar estoque de etiquetas do Cofre caso solicitado
        let stockSyncSummary = null;
        if (shouldSyncStock) {
            const batchUpdates = [];
            let consumedApplied = 0;

            for (const item of vaultSnap.allById.values()) {
                if (scannedIdSet.has(item.id)) {
                    batchUpdates.push({
                        ref: item._ref,
                        data: {
                            status: 'em reutilizacao',
                            event_id: null,
                            event_name: null,
                            updated_at: FieldValue.serverTimestamp()
                        }
                    });
                } else if (validMontadaIdSet.has(item.id)) {
                    // Preservar etiquetas que realmente estão Em Montagem na rua
                    continue;
                } else if (item.status !== 'consumida' || item.event_id || item.event_name) {
                    if (item.status !== 'consumida') consumedApplied++;
                    batchUpdates.push({
                        ref: item._ref,
                        data: {
                            status: 'consumida',
                            event_id: null,
                            event_name: null,
                            updated_at: FieldValue.serverTimestamp()
                        }
                    });
                }
            }

            await commitBatchUpdates(batchUpdates);

            const auditedByTypeCounts = {
                tipo_2: typeBreakdown['2'].valid_scanned_qty,
                tipo_5: typeBreakdown['5'].valid_scanned_qty,
                tipo_10: typeBreakdown['10'].valid_scanned_qty,
                tipo_bloco: typeBreakdown['bloco'].valid_scanned_qty,
                tipo_moedas: typeBreakdown['moedas'].valid_scanned_qty,
                tipo_moedas_miudas: typeBreakdown['moedas_miudas'].valid_scanned_qty
            };
            const zeroOffsets = { tipo_2: 0, tipo_5: 0, tipo_10: 0, tipo_bloco: 0, tipo_moedas: 0, tipo_moedas_miudas: 0 };
            const keptActiveIds = [...scannedIdSet, ...Array.from(validMontadaIdSet).filter(id => !scannedIdSet.has(id))];
            const calibratedAt = new Date().toISOString();

            if (vaultSnap.balancoRow) {
                await db.run(
                    'UPDATE blocagem_balanco SET mode = ?, calibrated_at = ?, calibrated_by = ?, notes = ?, cofre_informado = ?, manual_offset = ?, kept_active_ids = ? WHERE scope = ?',
                    [
                        'auditoria',
                        calibratedAt,
                        cleanResponsible,
                        cleanNotes || `Auditoria do Cofre por ${cleanResponsible}`,
                        JSON.stringify(auditedByTypeCounts),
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
                        cleanResponsible,
                        cleanNotes || `Auditoria do Cofre por ${cleanResponsible}`,
                        JSON.stringify(auditedByTypeCounts),
                        JSON.stringify(zeroOffsets),
                        JSON.stringify(keptActiveIds)
                    ]
                );
            }

            await db.invalidateCache(`blocagem_status_${currentMonth}`).catch(() => {});
            stockSyncSummary = {
                synced_at: calibratedAt,
                active_set_count: scannedIdSet.size,
                consumed_marked_count: consumedApplied,
                preserved_street_count: Array.from(validMontadaIdSet).filter(id => !scannedIdSet.has(id)).length
            };
        }

        // 7. Persistir Relatório Oficial em `cofre_auditorias`
        const nextId = await db._getNextId('cofre_auditorias');
        const protocol = `AUD-${String(nextId).padStart(4, '0')}`;
        const nowIso = new Date().toISOString();
        const cleanStartedAt = started_at && !Number.isNaN(new Date(started_at).getTime())
            ? new Date(started_at).toISOString()
            : nowIso;

        const sanitizedInvalidAttempts = (Array.isArray(invalid_attempts) ? invalid_attempts : [])
            .slice(0, 100)
            .map(a => ({
                raw_input: String((a && a.raw_input) || '').slice(0, 80),
                attempted_at: String((a && a.attempted_at) || '').slice(0, 30),
                reason: String((a && a.reason) || 'Não encontrada').slice(0, 100)
            }))
            .filter(a => a.raw_input);

        const auditDoc = {
            _numericId: nextId,
            protocol,
            responsible_name: cleanResponsible,
            created_by_id: req.user.id,
            created_by_username: req.user.username,
            started_at: cleanStartedAt,
            created_at: nowIso,
            audit_date_brt: toBrtDateStr(nowIso),
            reference_mode: refMode,
            reference_label: referenceLabel,
            base_expected_value: baseExpectedValue,
            additional_expected_value: addExpected,
            expected_value: expectedTotalValue,
            expected_labels_count: expectedLabelsCount,
            expected_labels_value: expectedLabelsValue,
            scanned_valid_count: scannedValidCount,
            scanned_valid_value: scannedValidValue,
            scanned_in_cofre_count: scannedInCofreCount,
            scanned_in_cofre_value: round2(scannedInCofreValue),
            scanned_recovered_count: scannedRecoveredCount,
            scanned_recovered_value: round2(scannedRecoveredValue),
            scanned_from_street_count: scannedFromStreetCount,
            scanned_from_street_value: round2(scannedFromStreetValue),
            lost_labels_count: lostLabelsCount,
            lost_labels_value: lostLabelsValue,
            unlabeled_items_count: sanitizedUnlabeled.length,
            unlabeled_total_units: unlabeledTotalUnits,
            unlabeled_value: unlabeledValue,
            unlabeled_packages_units: unlabeledPackagesUnits,
            unlabeled_packages_value: unlabeledPackagesValue,
            unlabeled_loose_units: unlabeledLooseUnits,
            unlabeled_loose_value: unlabeledLooseValue,
            physical_total_value: physicalTotalValue,
            divergence_value: divergenceValue,
            labels_only_divergence_value: labelsOnlyDivergenceValue,
            status_result: statusResult,
            stock_synced: shouldSyncStock,
            stock_sync_summary: stockSyncSummary,
            notes: cleanNotes,
            street_context: {
                mounted_labels_count: vaultSnap.streetSummary.total_count,
                mounted_labels_value: vaultSnap.streetSummary.total_value,
                active_events_count: vaultSnap.streetSummary.active_events_count,
                active_events: vaultSnap.streetSummary.active_events
            },
            financial_context: finRefs.extratoSnapshot,
            type_breakdown: typeBreakdown,
            valid_labels: validLabels,
            lost_labels: lostLabels,
            unlabeled_items: sanitizedUnlabeled,
            invalid_attempts: sanitizedInvalidAttempts
        };

        const docRef = await db.db.collection('cofre_auditorias').add(auditDoc);

        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [
                req.user.id,
                'create',
                'cofre_auditoria',
                nextId,
                JSON.stringify({
                    protocol,
                    responsible_name: cleanResponsible,
                    expected_value: expectedTotalValue,
                    scanned_valid_value: scannedValidValue,
                    unlabeled_value: unlabeledValue,
                    physical_total_value: physicalTotalValue,
                    divergence_value: divergenceValue,
                    scanned_valid_count: scannedValidCount,
                    lost_labels_count: lostLabelsCount,
                    stock_synced: shouldSyncStock
                })
            ]
        );

        res.status(201).json({
            success: true,
            audit: {
                id: nextId,
                _docId: docRef.id,
                ...auditDoc
            }
        });
    } catch (error) {
        console.error('Erro ao salvar relatório de auditoria do cofre:', error);
        res.status(500).json({ error: 'Erro ao gerar e salvar o relatório de auditoria' });
    }
});

// GET /api/auditoria
// Lista histórico de relatórios de auditoria salvos (projeção enxuta sem os arrays pesados)
router.get('/', async (req, res) => {
    try {
        const { start_date, end_date, responsible, status_result, limit } = req.query;
        const maxRows = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 300);

        const snap = await db.db.collection('cofre_auditorias')
            .orderBy('created_at', 'desc')
            .select(
                '_numericId',
                'protocol',
                'responsible_name',
                'created_by_username',
                'started_at',
                'created_at',
                'audit_date_brt',
                'reference_mode',
                'reference_label',
                'expected_value',
                'expected_labels_count',
                'expected_labels_value',
                'scanned_valid_count',
                'scanned_valid_value',
                'scanned_recovered_count',
                'scanned_from_street_count',
                'lost_labels_count',
                'lost_labels_value',
                'unlabeled_items_count',
                'unlabeled_total_units',
                'unlabeled_value',
                'physical_total_value',
                'divergence_value',
                'labels_only_divergence_value',
                'status_result',
                'stock_synced',
                'notes'
            )
            .get();

        let list = snap.docs.map(doc => {
            const d = doc.data() || {};
            const id = d._numericId || doc.id;
            const createdIso = toIsoOrNull(d.created_at) || d.created_at;
            return {
                id,
                protocol: d.protocol || `AUD-${String(id).padStart(4, '0')}`,
                responsible_name: d.responsible_name || d.created_by_username || '-',
                created_by_username: d.created_by_username || '-',
                started_at: toIsoOrNull(d.started_at) || d.started_at || createdIso,
                created_at: createdIso,
                audit_date_brt: d.audit_date_brt || toBrtDateStr(createdIso),
                reference_mode: d.reference_mode || 'estoque_cofre',
                reference_label: d.reference_label || 'Estoque Ativo do Cofre',
                expected_value: d.expected_value || 0,
                expected_labels_count: d.expected_labels_count || 0,
                expected_labels_value: d.expected_labels_value || 0,
                scanned_valid_count: d.scanned_valid_count || 0,
                scanned_valid_value: d.scanned_valid_value || 0,
                scanned_recovered_count: d.scanned_recovered_count || 0,
                scanned_from_street_count: d.scanned_from_street_count || 0,
                lost_labels_count: d.lost_labels_count || 0,
                lost_labels_value: d.lost_labels_value || 0,
                unlabeled_items_count: d.unlabeled_items_count || 0,
                unlabeled_total_units: d.unlabeled_total_units || 0,
                unlabeled_value: d.unlabeled_value || 0,
                physical_total_value: d.physical_total_value || 0,
                divergence_value: d.divergence_value || 0,
                labels_only_divergence_value: d.labels_only_divergence_value || 0,
                status_result: d.status_result || 'conforme',
                stock_synced: Boolean(d.stock_synced),
                notes: d.notes || ''
            };
        });

        if (start_date) {
            const s = String(start_date).slice(0, 10);
            list = list.filter(item => !item.audit_date_brt || item.audit_date_brt >= s);
        }
        if (end_date) {
            const e = String(end_date).slice(0, 10);
            list = list.filter(item => !item.audit_date_brt || item.audit_date_brt <= e);
        }
        if (status_result && status_result !== 'todos') {
            list = list.filter(item => item.status_result === status_result);
        }
        if (responsible && String(responsible).trim()) {
            const q = String(responsible).trim().toLowerCase();
            list = list.filter(item =>
                String(item.responsible_name || '').toLowerCase().includes(q) ||
                String(item.created_by_username || '').toLowerCase().includes(q) ||
                String(item.protocol || '').toLowerCase().includes(q) ||
                String(item.notes || '').toLowerCase().includes(q)
            );
        }

        res.json(list.slice(0, maxRows));
    } catch (error) {
        console.error('Erro ao listar histórico de auditorias:', error);
        res.status(500).json({ error: 'Erro ao listar histórico de auditorias' });
    }
});

// GET /api/auditoria/:id
// Retorna um relatório salvo completo com todas as etiquetas válidas, perdidas e valores sem etiqueta
router.get('/:id', async (req, res) => {
    try {
        const rawId = String(req.params.id || '').trim();
        let docSnap = null;

        if (/^\d+$/.test(rawId)) {
            const qSnap = await db.db.collection('cofre_auditorias')
                .where('_numericId', '==', parseInt(rawId, 10))
                .limit(1)
                .get();
            if (!qSnap.empty) docSnap = qSnap.docs[0];
        }
        if (!docSnap) {
            const direct = await db.db.collection('cofre_auditorias').doc(rawId).get();
            if (direct.exists) docSnap = direct;
        }

        if (!docSnap) {
            return res.status(404).json({ error: 'Relatório de auditoria não encontrado' });
        }

        const data = docSnap.data() || {};
        const id = data._numericId || docSnap.id;
        const result = {
            ...data,
            id,
            created_at: toIsoOrNull(data.created_at) || data.created_at,
            started_at: toIsoOrNull(data.started_at) || data.started_at
        };
        delete result._numericId;

        res.json(result);
    } catch (error) {
        console.error('Erro ao buscar relatório de auditoria:', error);
        res.status(500).json({ error: 'Erro ao carregar relatório de auditoria' });
    }
});

// DELETE /api/auditoria/:id (Apenas Master)
router.delete('/:id', auth.roleMiddleware(['master']), async (req, res) => {
    try {
        const rawId = String(req.params.id || '').trim();
        let docSnap = null;

        if (/^\d+$/.test(rawId)) {
            const qSnap = await db.db.collection('cofre_auditorias')
                .where('_numericId', '==', parseInt(rawId, 10))
                .limit(1)
                .get();
            if (!qSnap.empty) docSnap = qSnap.docs[0];
        }
        if (!docSnap) {
            const direct = await db.db.collection('cofre_auditorias').doc(rawId).get();
            if (direct.exists) docSnap = direct;
        }

        if (!docSnap) {
            return res.status(404).json({ error: 'Relatório de auditoria não encontrado' });
        }

        const data = docSnap.data() || {};
        const numId = data._numericId || rawId;
        await docSnap.ref.delete();

        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [
                req.user.id,
                'delete',
                'cofre_auditoria',
                numId,
                JSON.stringify({
                    protocol: data.protocol,
                    responsible_name: data.responsible_name,
                    created_at: data.created_at
                })
            ]
        );

        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao excluir relatório de auditoria:', error);
        res.status(500).json({ error: 'Erro ao excluir relatório de auditoria' });
    }
});

module.exports = router;
