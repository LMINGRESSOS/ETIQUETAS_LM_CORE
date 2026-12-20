const express = require('express');
const router = express.Router();
const admin = require('firebase-admin');
const authService = require('../auth');
const db = require('../database');

router.use(authService.authMiddleware.bind(authService));

const LOGISTICA_PROJECT_ID = 'logistica-lm-ingressos';
const CACHE_TTL_MS = 20 * 1000; // 20s cache em memória para resposta rápida
let costTablesCache = { data: null, fetchedAt: 0 };

function getLogisticaFirestore() {
    const existing = admin.apps.find(a => a && a.name === 'logistica');
    const logisticaApp = existing || admin.initializeApp({ projectId: LOGISTICA_PROJECT_ID }, 'logistica');
    return logisticaApp.firestore();
}

// Converte string de data ("YYYY-MM-DD" ou "DD/MM/YYYY") em objeto Date local (meio-dia)
function parseEventDate(raw) {
    if (!raw) return null;
    const str = String(raw).trim();
    const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
        const y = parseInt(isoMatch[1], 10);
        const m = parseInt(isoMatch[2], 10);
        const d = parseInt(isoMatch[3], 10);
        const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
        if (!isNaN(dt.getTime())) return dt;
    }
    const brMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
    if (brMatch) {
        const d = parseInt(brMatch[1], 10);
        const m = parseInt(brMatch[2], 10);
        let y = parseInt(brMatch[3], 10);
        if (y < 100) y += 2000;
        const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
        if (!isNaN(dt.getTime())) return dt;
    }
    const fallback = new Date(str);
    if (isNaN(fallback.getTime())) return null;
    fallback.setHours(12, 0, 0, 0);
    return fallback;
}

function toIsoDate(dt) {
    if (!dt || isNaN(dt.getTime())) return '';
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function toBrDate(dt) {
    if (!dt || isNaN(dt.getTime())) return '';
    const d = String(dt.getDate()).padStart(2, '0');
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const y = dt.getFullYear();
    return `${d}/${m}/${y}`;
}

// Obtém a data "hoje" no fuso de Brasília (America/Sao_Paulo) para evitar virada UTC à noite
function getBrazilToday() {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(new Date());
    const y = parseInt(parts.find(p => p.type === 'year')?.value || '2026', 10);
    const m = parseInt(parts.find(p => p.type === 'month')?.value || '1', 10);
    const d = parseInt(parts.find(p => p.type === 'day')?.value || '1', 10);
    return new Date(y, m - 1, d, 12, 0, 0, 0);
}

// Calcula início do ciclo semanal (padrão Logística: Quarta=3 a Terça, 7 dias)
function getCycleRange(cycle = 'wed_tue', offset = 0, customStart = '', customEnd = '') {
    if (cycle === 'custom' && customStart && customEnd) {
        const d1 = parseEventDate(customStart) || getBrazilToday();
        const d2 = parseEventDate(customEnd) || d1;
        const start = new Date(Math.min(d1.getTime(), d2.getTime()));
        const end = new Date(Math.max(d1.getTime(), d2.getTime()));
        start.setHours(0, 0, 0, 0);
        end.setHours(23, 59, 59, 999);
        return { startDate: start, endDate: end };
    }

    const startDay = cycle === 'mon_sun' ? 1 : 3; // 3 = Quarta-feira (padrão Eventos da Semana)
    const today = getBrazilToday();
    today.setHours(0, 0, 0, 0);
    const dow = today.getDay();
    const diffToStart = dow >= startDay ? (startDay - dow) : (startDay - dow - 7);

    const start = new Date(today);
    start.setDate(today.getDate() + diffToStart + (offset * 7));
    start.setHours(0, 0, 0, 0);

    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);

    return { startDate: start, endDate: end };
}

function normalizeKey(str) {
    return String(str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/(\d+)\s*[º°ªo]\s*dia/gi, '$1dia')
        .replace(/[^a-z0-9]/g, '');
}

function normalizeNameText(str) {
    return String(str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

// Equivalência validada entre nomes completos na Logística e nomes cadastrados no Core
const VERIFIED_MANAGER_ALIASES = {
    'allisson lucas brandao lima': 'lucas lima',
    'arthur ignacio de matos': 'arthur ignacio',
    'bruno endrigo coelho lacerda': 'bruno endrigo',
    'caio eduardo ramaldes coelho': 'caio',
    'cintia godoy da costa': 'cintia godoy',
    'cleverson bruno vicente': 'cleverson',
    'cristovao jose de souza silva guerson': 'cris',
    'dalton henrique nunes gaiardo': 'dalton',
    'daniele aparecida nicolau de miranda': 'daniele',
    'davi victor miranda marcelino': 'davi',
    'diego de souza silva': 'diego',
    'diego henrique silva cordeiro': 'diego cordeiro',
    'emanuel oliveira dias': 'emanuel dias',
    'gustavo filipe coelho': 'gustavo',
    'hugo geraldo de magalhaes': 'hugo',
    'isabela maria leite martimiano': 'isabela',
    'italo lemos pulier monteiro': 'italo lemos',
    'joao pedro de oliveira gomes': 'joao p.',
    'joao vitor fonseca goncalves da silva': 'joao vitor',
    'jorge henrique resende vieira': 'jorge',
    'jorge henrique r vieira': 'jorge',
    'jose policarpo martins junior': 'jose',
    'layana mayra ap. de paula': 'layana',
    'layana mayra aparecida de paula': 'layana',
    'layne talita de oliveira marques': 'layne',
    'lucas da silva gouvea': 'lucas gouvea',
    'lucas laureano da silva': 'lucas laureano',
    'lucas martins nogueira': 'lucas nogueira',
    'maria luisa rodrigues de sa': 'maria luisa sa',
    'maria luiza de souza ferreira': 'maria luiza',
    'natalia maria de oliveira reis': 'natalia reis',
    'nathally diessy ambrosio ferreira': 'nathally',
    'otavio augusto fernandes da silva': 'otavio',
    'ramon oliveira braga': 'ramon braga',
    'rodrigo marliere de freitas': 'rodrigo marliere',
    'roger gripp borel': 'roger gripp',
    'sabrina amanda lopes teixeira': 'sabrina',
    'thiago egidio oliveira correia de souza': 'thiago',
    'valter ciro nicolau neto': 'valter',
    'warlen correia': 'warlen',
    'washington roberto carvalho da silva': 'washington',
    'werison igor lopes': 'igor',
    'wiltom luiz de andrade oliveira': 'wiltom'
};

// Homônimos ou nomes pendentes de aprovação explícita (todos os 42 históricos já aprovados)
const PENDING_APPROVAL_NAMES = new Set([]);

function resolveManagersForEvent(rawManagerStr, coreManagers) {
    if (!rawManagerStr || !Array.isArray(coreManagers) || coreManagers.length === 0) {
        return { matchedManagers: [], matchedManagerIds: [], unmatchedManagers: [] };
    }

    const coreByNorm = new Map();
    const corePrepared = coreManagers.map(m => {
        const norm = normalizeNameText(m.name);
        coreByNorm.set(norm, m);
        const tokens = norm.replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
        return { manager: m, norm, tokens };
    });

    const parts = String(rawManagerStr)
        .split(/[,;/]+/)
        .map(s => s.trim())
        .filter(Boolean);

    const matchedManagers = [];
    const matchedIdsSet = new Set();
    const unmatchedManagers = [];

    for (const rawPart of parts) {
        const normPart = normalizeNameText(rawPart);
        if (!normPart) continue;

        let found = null;

        // 1. Mapa explícito verificado
        const mappedCoreNorm = VERIFIED_MANAGER_ALIASES[normPart];
        if (mappedCoreNorm && coreByNorm.has(mappedCoreNorm)) {
            found = coreByNorm.get(mappedCoreNorm);
        } else if (coreByNorm.has(normPart)) {
            // 2. Igualdade direta (caso cadastrem com o mesmo nome no Core)
            found = coreByNorm.get(normPart);
        } else if (!PENDING_APPROVAL_NAMES.has(normPart)) {
            // 3. Fallback seguro por palavras completas somente quando houver correspondência única
            const partWords = new Set(normPart.replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean));
            const candidates = corePrepared.filter(c =>
                c.tokens.length > 0 && c.tokens.every(tk => tk.length >= 2 && partWords.has(tk))
            );
            if (candidates.length === 1) {
                found = candidates[0].manager;
            }
        }

        if (found) {
            const idKey = String(found.id);
            if (!matchedIdsSet.has(idKey)) {
                matchedIdsSet.add(idKey);
                matchedManagers.push({ id: found.id, name: found.name, sourceName: rawPart });
            }
        } else {
            unmatchedManagers.push(rawPart);
        }
    }

    return {
        matchedManagers,
        matchedManagerIds: matchedManagers.map(m => m.id),
        unmatchedManagers
    };
}

function timestampString(doc) {
    const val = doc.updatedAt || doc.dateSaved || doc.createdAt || '';
    if (val && typeof val.toDate === 'function') {
        return val.toDate().toISOString();
    }
    return String(val || '');
}

function decodeBasicHtmlEntities(str) {
    if (!str) return '';
    const entityMap = {
        '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ',
        '&ccedil;': 'ç', '&Ccedil;': 'Ç',
        '&atilde;': 'ã', '&Atilde;': 'Ã', '&otilde;': 'õ', '&Otilde;': 'Õ',
        '&aacute;': 'á', '&Aacute;': 'Á', '&eacute;': 'é', '&Eacute;': 'É',
        '&iacute;': 'í', '&Iacute;': 'Í', '&oacute;': 'ó', '&Oacute;': 'Ó',
        '&uacute;': 'ú', '&Uacute;': 'Ú', '&acirc;': 'â', '&Acirc;': 'Â',
        '&ecirc;': 'ê', '&Ecirc;': 'Ê', '&ocirc;': 'ô', '&Ocirc;': 'Ô'
    };
    return String(str).replace(/&[a-zA-Z0-9#]+;/g, m => (entityMap[m] !== undefined ? entityMap[m] : m));
}

function cleanLogisticaText(raw) {
    const str = decodeBasicHtmlEntities(String(raw || '')).replace(/\s+/g, ' ').trim();
    if (!str) return '';
    const norm = str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (/^(a definir|local a definir|cidade a definir|indefinid[oa]|nao informad[oa]|n\/?a|-+)$/.test(norm)) {
        return '';
    }
    return str;
}

function normalizeLogisticaCityForCore(rawCity) {
    const clean = cleanLogisticaText(rawCity);
    if (!clean) return '';
    const withoutUf = clean.replace(/\s*[/-]\s*[A-Za-z]{2}\s*$/, '').trim();
    return (withoutUf || clean).toUpperCase();
}

function extractFieldFromDescription(description, fieldLabel) {
    if (!description) return '';
    const re = new RegExp(`(?:^|\\n)\\s*${fieldLabel}\\s*:\\s*([^\\n\\r]+)`, 'i');
    const m = String(description).match(re);
    return m && m[1] ? cleanLogisticaText(m[1]) : '';
}

async function batchGetDocsMap(firestoreDb, collectionName, ids) {
    const result = new Map();
    const uniqueIds = [...new Set((ids || []).map(id => String(id || '').trim()).filter(Boolean))];
    if (uniqueIds.length === 0) return result;
    const CHUNK_SIZE = 100;
    for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
        const chunk = uniqueIds.slice(i, i + CHUNK_SIZE);
        const refs = chunk.map(id => firestoreDb.collection(collectionName).doc(id));
        const snaps = await firestoreDb.getAll(...refs);
        for (const snap of snaps) {
            if (snap.exists) {
                result.set(snap.id, snap.data() || {});
            }
        }
    }
    return result;
}

// Calcula equivalência exata entre Tabela de Custos (Logística) e Cálculo de Troco (Core)
function mapCostTableToCore(doc) {
    const servicos = Array.isArray(doc.servicos) ? doc.servicos : [];
    const trocoRow = servicos.find(s => s && (s.id === 5 || String(s.name || '').toUpperCase().includes('TROCO')));
    const trocoQty = (trocoRow && !trocoRow.isHidden) ? (Number(trocoRow.qty) || 0) : 0;

    const ev = doc.evento || {};
    const normUp = (v) => String(v || '').toUpperCase().trim();

    let caixaFixo = 0;
    let caixaMovel = 0;
    let gerenteDuoCaixaFixo = 0;
    let caixaLmTab = 0;
    let bilheteria = 0;
    let estacionamento = 0;

    // 1. Gerente DUO (ex.: "GERENTE DUO CAIXA FIXO", "GERENTE DUO | CAIXA", "GERENTE GERAL CAIXA FIXO")
    const gDuoQty = Number(ev.gerenteDuo) || 0;
    const gDuoLbl = normUp(ev.gerenteDuoLabel !== undefined ? ev.gerenteDuoLabel : 'GERENTE DUO');
    let gDuoCountedAsCaixa = false;
    if (gDuoQty > 0 && (gDuoLbl.includes('CAIXA') || gDuoLbl.includes('ATUANDO'))) {
        gDuoCountedAsCaixa = true;
        if (gDuoLbl.includes('TAB')) {
            caixaLmTab += gDuoQty;
        } else {
            gerenteDuoCaixaFixo += gDuoQty;
        }
    }

    // 2. Gerente PASS (caso renomeado para operar caixa)
    const gPassQty = Number(ev.gerentePass) || 0;
    const gPassLbl = normUp(ev.gerentePassLabel !== undefined ? ev.gerentePassLabel : 'GERENTE PASS');
    if (gPassQty > 0 && gPassLbl.includes('CAIXA')) {
        if (gPassLbl.includes('TAB')) caixaLmTab += gPassQty;
        else gerenteDuoCaixaFixo += gPassQty;
    }

    // 3. Caixa Fixo
    const cfQty = Number(ev.caixaFixo) || 0;
    const cfLbl = normUp(ev.caixaFixoLabel !== undefined ? ev.caixaFixoLabel : 'CAIXA FIXO');
    if (cfQty > 0 && !cfLbl.includes('SOMENTE PIX') && !cfLbl.includes('SEM TROCO')) {
        if (cfLbl.includes('TAB')) caixaLmTab += cfQty;
        else if (cfLbl.includes('BILHETERIA') || cfLbl.includes('BILHETEIRO')) bilheteria += cfQty;
        else if (cfLbl.includes('ESTACIONAMENTO')) estacionamento += cfQty;
        else caixaFixo += cfQty;
    }

    // 4. Caixa Móvel
    const cmQty = Number(ev.caixaMovel) || 0;
    const cmLbl = normUp(ev.caixaMovelLabel !== undefined ? ev.caixaMovelLabel : 'CAIXA MÓVEL');
    if (cmQty > 0 && !cmLbl.includes('SOMENTE PIX') && !cmLbl.includes('SEM TROCO')) {
        if (cmLbl.includes('TAB')) caixaLmTab += cmQty;
        else if (cmLbl.includes('BILHETERIA') || cmLbl.includes('BILHETEIRO')) bilheteria += cmQty;
        else if (cmLbl.includes('ESTACIONAMENTO')) estacionamento += cmQty;
        else caixaMovel += cmQty;
    }

    // 5. Bilheteria
    const biQty = Number(ev.bilheteria) || 0;
    const biLbl = normUp(ev.bilheteriaLabel !== undefined ? ev.bilheteriaLabel : 'BILHETERIA');
    if (biQty > 0 && !biLbl.includes('SOMENTE PIX') && !biLbl.includes('SEM TROCO')) {
        if (biLbl.includes('TAB')) caixaLmTab += biQty;
        else if (biLbl.includes('ESTACIONAMENTO') && !biLbl.includes('BILHETERIA')) estacionamento += biQty;
        else bilheteria += biQty;
    }

    // 6. Campos diretos ev.tab e ev.caixaEstacionamento (se existirem)
    if (Number(ev.tab) > 0) {
        caixaLmTab += Number(ev.tab) || 0;
    }
    if (Number(ev.caixaEstacionamento) > 0) {
        estacionamento += Number(ev.caixaEstacionamento) || 0;
    }

    // 7. Funções customizadas (ex.: "CAIXA LM | TAB", "CAIXA MÓVEL LOCAL", "CAIXA FIXO LOCAL", "BILHETERIA LOCAL")
    const customRoles = Array.isArray(ev.customRoles)
        ? ev.customRoles
        : (ev.customRoles && typeof ev.customRoles === 'object')
            ? Object.entries(ev.customRoles).map(([k, v]) => ({
                id: v?.id || k,
                label: v?.label || k,
                qty: Number(v?.qty !== undefined ? v.qty : v) || 0
            }))
            : [];

    let hasTabRole = caixaLmTab > 0;
    for (const r of customRoles) {
        if (!r) continue;
        const lbl = normUp(r.label || '');
        const q = Number(r.qty) || 0;
        if (q <= 0 || lbl.includes('SOMENTE PIX') || lbl.includes('SEM TROCO')) continue;

        if (lbl.includes('TAB')) {
            caixaLmTab += q;
            hasTabRole = true;
        } else if (lbl.includes('BILHETERIA') || lbl.includes('BILHETEIRO')) {
            bilheteria += q;
        } else if (lbl.includes('ESTACIONAMENTO')) {
            estacionamento += q;
        } else if (lbl.includes('GERENTE') && lbl.includes('CAIXA')) {
            gerenteDuoCaixaFixo += q;
        } else if (lbl.includes('CAIXA')) {
            if (lbl.includes('FIXO')) caixaFixo += q;
            else caixaMovel += q;
        }
    }

    // Fallback: MÁQUINA LM | TAB nos serviços caso não haja linha TAB explícita nos cargos
    if (!hasTabRole) {
        const tabServ = servicos.find(s => s && !s.isHidden && normUp(s.name).includes('TAB'));
        if (tabServ && Number(tabServ.qty) > 0) {
            caixaLmTab += Number(tabServ.qty) || 0;
        }
    }

    // Equivalência para os campos do Core respeitando a linha TROCO:
    // - A linha TROCO determina a quantidade de troco que teremos (soma caixa fixo/móvel + caixa tab)
    // - Caixas duo = caixa fixo + caixa movel + gerente duo caixa fixo
    // - Caixas KILO (TAB) = caixa lm tab
    // - Qtd. Bilheteria = bilheteria
    let caixasDuo = caixaFixo + caixaMovel + gerenteDuoCaixaFixo;
    let caixasKilo = caixaLmTab;
    let qtdBilheteria = bilheteria;
    let qtdEstacionamento = estacionamento;

    if (trocoQty <= 0) {
        caixasDuo = 0;
        caixasKilo = 0;
        qtdBilheteria = 0;
        qtdEstacionamento = 0;
    } else {
        // Se o Gerente DUO vai operar caixa (contabilizado na linha TROCO) sem label renomeado
        const sumAllPositions = caixasDuo + caixasKilo + qtdBilheteria + qtdEstacionamento;
        if (!gDuoCountedAsCaixa && gDuoQty > 0 && trocoQty > sumAllPositions) {
            const extraMgrCaixa = Math.min(gDuoQty, trocoQty - sumAllPositions);
            gerenteDuoCaixaFixo += extraMgrCaixa;
            caixasDuo += extraMgrCaixa;
        }

        // Se houver mais operadores de caixa do que trocos na linha TROCO (ex.: caixas somente Pix/Cartão),
        // limita a soma (Caixas DUO + Caixas TAB) à quantidade da linha TROCO
        if (caixasDuo + caixasKilo > trocoQty) {
            caixasKilo = Math.min(caixasKilo, trocoQty);
            caixasDuo = Math.max(0, trocoQty - caixasKilo);
        } else if (caixasDuo === 0 && caixasKilo === 0 && qtdBilheteria + qtdEstacionamento > trocoQty) {
            qtdBilheteria = Math.min(qtdBilheteria, trocoQty);
            qtdEstacionamento = Math.max(0, Math.min(qtdEstacionamento, trocoQty - qtdBilheteria));
        }
    }

    const dtObj = parseEventDate(doc.eventDate);
    const weekdays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

    return {
        id: String(doc.id || doc._docId || ''),
        baseEventId: doc.baseEventId ? String(doc.baseEventId) : null,
        eventName: String(doc.eventName || '').trim(),
        eventDate: dtObj ? toIsoDate(dtObj) : String(doc.eventDate || '').trim(),
        eventDateBr: dtObj ? toBrDate(dtObj) : String(doc.eventDate || '').trim(),
        weekday: dtObj ? weekdays[dtObj.getDay()] : '',
        clientName: String(doc.clientName || doc.producerName || '').trim(),
        managerName: String(doc.managerName || '').trim(),
        isCostTableSent: !!doc.isCostTableSent,
        isTrocoOk: !!doc.isTrocoOk,
        needsTroco: trocoQty > 0,
        isTrocoPendente: trocoQty > 0 && !doc.isTrocoOk,
        trocoQty,
        caixasDuo,
        caixasKilo,
        bilheteria: qtdBilheteria,
        estacionamento: qtdEstacionamento,
        breakdown: {
            caixaFixo,
            caixaMovel,
            gerenteDuoCaixaFixo,
            caixaLmTab,
            bilheteria,
            estacionamento
        }
    };
}

async function fetchAllCostTables(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && costTablesCache.data && (now - costTablesCache.fetchedAt < CACHE_TTL_MS)) {
        return costTablesCache.data;
    }

    const logisticaDb = getLogisticaFirestore();
    const snapshot = await logisticaDb.collection('costTables').get();
    const items = snapshot.docs.map(d => ({ _docId: d.id, id: d.id, ...d.data() }));
    costTablesCache = { data: items, fetchedAt: now };
    return items;
}

// GET /api/logistica/eventos-semana
router.get('/eventos-semana', async (req, res) => {
    try {
        const cycle = req.query.cycle === 'mon_sun' ? 'mon_sun' : (req.query.cycle === 'custom' ? 'custom' : 'wed_tue');
        const offset = parseInt(req.query.offset || '0', 10) || 0;
        const forceRefresh = req.query.refresh === 'true';

        const { startDate, endDate } = getCycleRange(cycle, offset, req.query.start, req.query.end);

        const [allTables, existingAssemblies, activeManagers] = await Promise.all([
            fetchAllCostTables(forceRefresh),
            db.all('SELECT id, event_name, status, event_parameters, created_at FROM assemblies').catch(() => []),
            db.all('SELECT id, name, status FROM managers WHERE status = ?', ['active']).catch(() => [])
        ]);

        // Filtrar pelo período da semana e deduplicar exatamente como Eventos da Semana (Logística)
        const dedupMap = new Map();
        for (const item of allTables) {
            if (!item || !item.eventDate || !item.eventName) continue;
            if (item.is_mock_unsent || String(item.id || '').startsWith('unsent_')) continue;

            const dt = parseEventDate(item.eventDate);
            if (!dt || dt < startDate || dt > endDate) continue;

            const baseKey = item.baseEventId && !String(item.baseEventId).startsWith('pending_')
                ? `base_${item.baseEventId}`
                : null;
            const normName = normalizeKey(item.eventName);
            const dateIso = toIsoDate(dt);
            const key = baseKey || (normName && dateIso ? `nd_${normName}__${dateIso}` : `id_${item.id}`);

            const prev = dedupMap.get(key);
            if (!prev || timestampString(item) >= timestampString(prev)) {
                dedupMap.set(key, item);
            }
        }

        // Mapear montagens já criadas no Core (qualquer status exceto cancelado/excluído) para bloquear nova seleção
        const createdLogisticaIds = new Set();
        const createdLogisticaBaseIds = new Set();
        const assembliesByNormName = new Map();

        for (const a of (existingAssemblies || [])) {
            if (!a) continue;
            const st = String(a.status || '').toLowerCase();
            if (st === 'cancelado' || st === 'excluido') continue;

            let ep = a.event_parameters;
            if (typeof ep === 'string') {
                try { ep = JSON.parse(ep); } catch (e) { ep = null; }
            }
            if (ep && typeof ep === 'object') {
                if (Array.isArray(ep.logistica_event_ids)) {
                    ep.logistica_event_ids.forEach(id => { if (id) createdLogisticaIds.add(String(id)); });
                }
                if (Array.isArray(ep.logistica_base_event_ids)) {
                    ep.logistica_base_event_ids.forEach(id => { if (id) createdLogisticaBaseIds.add(String(id)); });
                }
            }

            if (!a.event_name) continue;
            const normA = normalizeKey(a.event_name);
            if (!normA) continue;

            const epDateObj = (ep && ep.event_date) ? parseEventDate(ep.event_date) : null;
            const createdDateObj = a.created_at ? parseEventDate(a.created_at) : null;

            if (!assembliesByNormName.has(normA)) {
                assembliesByNormName.set(normA, []);
            }
            assembliesByNormName.get(normA).push({
                status: st,
                epDate: epDateObj,
                epDateIso: epDateObj ? toIsoDate(epDateObj) : '',
                createdDate: createdDateObj
            });
        }

        const isEventAlreadyCreated = (mapped) => {
            if (mapped.id && createdLogisticaIds.has(String(mapped.id))) return true;
            if (mapped.baseEventId && !String(mapped.baseEventId).startsWith('pending_') && createdLogisticaBaseIds.has(String(mapped.baseEventId))) {
                return true;
            }
            const normEv = normalizeKey(mapped.eventName);
            if (!normEv || !assembliesByNormName.has(normEv)) return false;

            const evDateObj = parseEventDate(mapped.eventDate);
            const candidates = assembliesByNormName.get(normEv);
            const MAX_DIFF_MS = 15 * 24 * 60 * 60 * 1000;

            return candidates.some(c => {
                if (c.status !== 'concluido' && c.status !== 'desmontado') return true;
                if (c.epDate && evDateObj) {
                    return c.epDateIso === mapped.eventDate || Math.abs(c.epDate.getTime() - evDateObj.getTime()) <= MAX_DIFF_MS;
                }
                if (!c.epDate && c.createdDate && evDateObj) {
                    return Math.abs(c.createdDate.getTime() - evDateObj.getTime()) <= MAX_DIFF_MS;
                }
                return true;
            });
        };

        const dedupItems = Array.from(dedupMap.values());

        // Buscar eventos base (events/{baseEventId}) e cadastros do produtor (financeClients/{clientId})
        // na Logística para enriquecer gerentes, cidade, local e dados cadastrais do produtor.
        const validBaseIds = [...new Set(
            dedupItems
                .filter(d => d && d.baseEventId && !String(d.baseEventId).startsWith('pending_'))
                .map(d => String(d.baseEventId).trim())
                .filter(Boolean)
        )];

        let baseEventsMap = new Map();
        let financeClientsMap = new Map();
        const baseManagersMap = new Map();

        try {
            const logisticaDb = getLogisticaFirestore();
            if (validBaseIds.length > 0) {
                baseEventsMap = await batchGetDocsMap(logisticaDb, 'events', validBaseIds);
                for (const [baseId, evData] of baseEventsMap.entries()) {
                    const roster = Array.isArray(evData.roster) ? evData.roster : [];
                    const mgrNames = roster
                        .filter(r => r && r.name && /gerente|tecnico|técnico/i.test(String(r.role || '')))
                        .map(r => String(r.name).trim())
                        .filter(Boolean);
                    if (mgrNames.length > 0) {
                        baseManagersMap.set(baseId, [...new Set(mgrNames)].join(', '));
                    } else if (evData.managerName) {
                        baseManagersMap.set(baseId, String(evData.managerName).trim());
                    }
                }
            }

            const clientIds = [...new Set(
                dedupItems
                    .map(d => {
                        const baseEv = d && d.baseEventId ? baseEventsMap.get(String(d.baseEventId).trim()) : null;
                        return cleanLogisticaText(d?.clientId || baseEv?.clientId || '');
                    })
                    .filter(Boolean)
            )];

            if (clientIds.length > 0) {
                financeClientsMap = await batchGetDocsMap(logisticaDb, 'financeClients', clientIds);
            }
        } catch (e) {
            console.warn('Falha ao buscar dados complementares de eventos/produtores na Logística:', e.message);
        }

        // Pré-agregar cidades conhecidas por produtor na semana para preencher Cidades de Atuação com mais precisão
        const citiesByProducerKey = new Map();
        const preparedMeta = dedupItems.map(doc => {
            const baseId = (doc.baseEventId && !String(doc.baseEventId).startsWith('pending_'))
                ? String(doc.baseEventId).trim()
                : '';
            const baseEv = baseId ? (baseEventsMap.get(baseId) || null) : null;
            const effectiveClientId = cleanLogisticaText(doc.clientId || baseEv?.clientId || '');
            const finClient = effectiveClientId ? (financeClientsMap.get(effectiveClientId) || null) : null;

            const effectiveClientName = cleanLogisticaText(
                doc.clientName
                || doc.producerName
                || baseEv?.client
                || baseEv?.producerName
                || finClient?.name
                || finClient?.lmduoUserName
                || extractFieldFromDescription(baseEv?.description, 'Produtor')
            );
            const rawCity = cleanLogisticaText(
                doc.eventCity
                || doc.city
                || baseEv?.city
                || extractFieldFromDescription(baseEv?.description, 'Cidade')
            );
            const cityForCore = normalizeLogisticaCityForCore(rawCity);
            const effectiveLocation = cleanLogisticaText(
                doc.eventLocation
                || baseEv?.location
                || baseEv?.whatsappLocation
                || finClient?.briefingDefaultVenue
                || extractFieldFromDescription(baseEv?.description, 'Local')
            );

            const prodKey = effectiveClientId
                ? `id_${effectiveClientId}`
                : (effectiveClientName ? `nm_${normalizeNameText(effectiveClientName)}` : '');
            if (prodKey && cityForCore) {
                if (!citiesByProducerKey.has(prodKey)) citiesByProducerKey.set(prodKey, new Set());
                citiesByProducerKey.get(prodKey).add(cityForCore);
            }

            return {
                doc,
                baseId,
                baseEv,
                finClient,
                prodKey,
                effectiveClientId,
                effectiveClientName,
                rawCity,
                cityForCore,
                effectiveLocation
            };
        });

        const events = preparedMeta
            .map(meta => {
                const { doc, baseId, finClient, prodKey, effectiveClientId, effectiveClientName, rawCity, cityForCore, effectiveLocation } = meta;
                const effectiveManagerName = String(doc.managerName || '').trim()
                    || (baseId ? (baseManagersMap.get(baseId) || '') : '');
                const mapped = mapCostTableToCore({
                    ...doc,
                    clientName: effectiveClientName || doc.clientName || doc.producerName || '',
                    managerName: effectiveManagerName
                });

                const aggregatedCities = prodKey && citiesByProducerKey.has(prodKey)
                    ? Array.from(citiesByProducerKey.get(prodKey)).join(', ')
                    : cityForCore;
                const producerDefaultVenue = cleanLogisticaText(finClient?.briefingDefaultVenue || '');
                const producerEmail = cleanLogisticaText(finClient?.email || finClient?.lmduoUserEmail || '');
                const producerOrganizers = cleanLogisticaText(finClient?.briefingOrganizers || '');

                mapped.clientName = effectiveClientName || mapped.clientName;
                mapped.logisticaClientId = effectiveClientId || null;
                mapped.eventCity = cityForCore;
                mapped.eventCityRaw = rawCity;
                mapped.eventLocation = effectiveLocation;
                mapped.producerData = {
                    name: mapped.clientName || '',
                    clientId: effectiveClientId || null,
                    city: cityForCore,
                    cityRaw: rawCity,
                    cities: aggregatedCities || cityForCore || '',
                    location: effectiveLocation,
                    defaultVenue: producerDefaultVenue,
                    email: producerEmail,
                    organizers: producerOrganizers
                };

                mapped.alreadyCreated = isEventAlreadyCreated(mapped);
                const mgrMatch = resolveManagersForEvent(mapped.managerName, activeManagers);
                mapped.matchedManagers = mgrMatch.matchedManagers;
                mapped.matchedManagerIds = mgrMatch.matchedManagerIds;
                mapped.unmatchedManagers = mgrMatch.unmatchedManagers;
                return mapped;
            })
            .sort((a, b) => {
                const getRank = (ev) => {
                    if (ev.alreadyCreated) return 2;
                    if (!ev.isTrocoPendente) return 1;
                    return 0;
                };
                const rDiff = getRank(a) - getRank(b);
                if (rDiff !== 0) return rDiff;
                const cmpDate = String(a.eventDate || '').localeCompare(String(b.eventDate || ''));
                if (cmpDate !== 0) return cmpDate;
                return String(a.eventName || '').localeCompare(String(b.eventName || ''));
            });

        res.json({
            cycle,
            offset,
            startDate: toIsoDate(startDate),
            endDate: toIsoDate(endDate),
            startDateBr: toBrDate(startDate),
            endDateBr: toBrDate(endDate),
            totalEvents: events.length,
            events
        });
    } catch (error) {
        console.error('Erro ao buscar eventos da semana na Logística:', error);
        res.status(500).json({
            error: 'Não foi possível consultar os eventos da semana no sistema de Logística.',
            details: error.message
        });
    }
});

// Sincroniza o status de Troco Pendente <-> Troco OK no projeto logistica-lm-ingressos
// quando uma previsão/montagem de troco é criada ou excluída no Etiqueta Core.
async function syncTrocoStatusToLogistica({ eventName, eventParameters, isTrocoOk, username, excludeAssemblyId = null }) {
    let ep = eventParameters;
    if (typeof ep === 'string') {
        try { ep = JSON.parse(ep); } catch (e) { ep = null; }
    }

    const targetIds = new Set(
        (ep && Array.isArray(ep.logistica_event_ids) ? ep.logistica_event_ids : [])
            .map(id => String(id || '').trim())
            .filter(Boolean)
    );
    const targetBaseIds = new Set(
        (ep && Array.isArray(ep.logistica_base_event_ids) ? ep.logistica_base_event_ids : [])
            .map(id => String(id || '').trim())
            .filter(id => id && !id.startsWith('pending_'))
    );
    const epDateObj = (ep && ep.event_date) ? parseEventDate(ep.event_date) : null;
    const epDateIso = epDateObj ? toIsoDate(epDateObj) : '';
    const normEventName = normalizeKey(eventName);

    if (targetIds.size === 0 && targetBaseIds.size === 0 && !normEventName) {
        return { updatedCount: 0, updatedIds: [] };
    }

    // Ao reverter (exclusão de montagem no Core), garantir que não exista outra montagem ativa/criada cobrindo o mesmo evento
    const stillActiveIds = new Set();
    const stillActiveBaseIds = new Set();
    const stillActiveNameDates = new Set();
    if (!isTrocoOk) {
        const remaining = await db.all('SELECT id, event_name, status, event_parameters FROM assemblies').catch(() => []);
        for (const a of (remaining || [])) {
            if (!a) continue;
            if (excludeAssemblyId !== null && String(a.id) === String(excludeAssemblyId)) continue;
            const st = String(a.status || '').toLowerCase();
            if (st === 'cancelado' || st === 'excluido') continue;

            let aEp = a.event_parameters;
            if (typeof aEp === 'string') {
                try { aEp = JSON.parse(aEp); } catch (e) { aEp = null; }
            }
            if (aEp && typeof aEp === 'object') {
                if (Array.isArray(aEp.logistica_event_ids)) {
                    aEp.logistica_event_ids.forEach(id => { if (id) stillActiveIds.add(String(id)); });
                }
                if (Array.isArray(aEp.logistica_base_event_ids)) {
                    aEp.logistica_base_event_ids.forEach(id => { if (id) stillActiveBaseIds.add(String(id)); });
                }
            }
            const normA = normalizeKey(a.event_name);
            const aDateObj = (aEp && aEp.event_date) ? parseEventDate(aEp.event_date) : null;
            const aDateIso = aDateObj ? toIsoDate(aDateObj) : '';
            if (normA) {
                stillActiveNameDates.add(aDateIso ? `${normA}__${aDateIso}` : normA);
            }
        }
    }

    const logisticaDb = getLogisticaFirestore();
    const snapshot = await logisticaDb.collection('costTables').get();
    const allDocs = snapshot.docs.map(d => ({ _docId: d.id, id: d.id, _ref: d.ref, ...d.data() }));

    // Expandir baseEventId dos documentos referenciados por ID direto para cobrir eventuais revisões da mesma tabela
    for (const d of allDocs) {
        if (targetIds.has(String(d._docId)) || targetIds.has(String(d.id))) {
            if (d.baseEventId && !String(d.baseEventId).startsWith('pending_')) {
                targetBaseIds.add(String(d.baseEventId));
            }
        }
    }

    const useNameFallback = targetIds.size === 0 && targetBaseIds.size === 0 && Boolean(normEventName);
    const todayMs = getBrazilToday().getTime();
    const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

    const matchedDocs = [];
    const matchedBaseIds = new Set();

    for (const doc of allDocs) {
        if (!doc || doc.is_mock_unsent || String(doc._docId || '').startsWith('unsent_')) continue;

        const docIdStr = String(doc._docId);
        const innerIdStr = String(doc.id || doc._docId);
        const baseIdStr = (doc.baseEventId && !String(doc.baseEventId).startsWith('pending_')) ? String(doc.baseEventId) : '';

        const byId = targetIds.has(docIdStr) || targetIds.has(innerIdStr);
        const byBase = Boolean(baseIdStr && targetBaseIds.has(baseIdStr));
        let byNameDate = false;

        if (!byId && !byBase && useNameFallback) {
            const docNorm = normalizeKey(doc.eventName);
            if (docNorm && docNorm === normEventName) {
                const docDateObj = parseEventDate(doc.eventDate);
                const docDateIso = docDateObj ? toIsoDate(docDateObj) : '';
                if (epDateIso && docDateIso) {
                    byNameDate = (epDateIso === docDateIso);
                } else if (!epDateIso && docDateObj) {
                    byNameDate = Math.abs(docDateObj.getTime() - todayMs) <= SEVEN_DAYS_MS;
                }
            }
        }

        if (!byId && !byBase && !byNameDate) continue;

        const servicos = Array.isArray(doc.servicos) ? doc.servicos : [];
        const trocoRow = servicos.find(s => s && (s.id === 5 || String(s.name || '').toUpperCase().includes('TROCO')));
        const trocoQty = (trocoRow && !trocoRow.isHidden) ? (Number(trocoRow.qty) || 0) : 0;

        if (isTrocoOk) {
            if (trocoQty <= 0) continue;
        } else {
            if (!doc.isTrocoOk) continue;
            const docNorm = normalizeKey(doc.eventName);
            const docDateObj = parseEventDate(doc.eventDate);
            const docDateIso = docDateObj ? toIsoDate(docDateObj) : '';
            if (stillActiveIds.has(docIdStr) || stillActiveIds.has(innerIdStr)) continue;
            if (baseIdStr && stillActiveBaseIds.has(baseIdStr)) continue;
            if (docNorm && (stillActiveNameDates.has(`${docNorm}__${docDateIso}`) || stillActiveNameDates.has(docNorm))) continue;
        }

        matchedDocs.push(doc);
        if (baseIdStr) matchedBaseIds.add(baseIdStr);
    }

    if (matchedDocs.length === 0) {
        return { updatedCount: 0, updatedIds: [] };
    }

    const { FieldValue } = require('firebase-admin/firestore');
    const batch = logisticaDb.batch();
    const nowIso = new Date().toISOString();
    const actorLabel = username ? `${String(username).trim().toUpperCase()} (Etiqueta Core)` : 'Etiqueta Core';

    for (const doc of matchedDocs) {
        if (isTrocoOk) {
            batch.update(doc._ref, {
                isTrocoOk: true,
                trocoUpdatedBy: actorLabel,
                trocoUpdatedAt: nowIso
            });
        } else {
            batch.update(doc._ref, {
                isTrocoOk: false,
                trocoUpdatedBy: FieldValue.delete(),
                trocoUpdatedAt: FieldValue.delete()
            });
        }
    }

    // Sincronizar também events/{baseEventId}.trocoConcluido usado no Dashboard da Logística
    if (matchedBaseIds.size > 0) {
        try {
            const eventRefs = Array.from(matchedBaseIds).map(id => logisticaDb.collection('events').doc(id));
            const eventSnaps = await logisticaDb.getAll(...eventRefs);
            for (const snap of eventSnaps) {
                if (snap.exists) {
                    batch.update(snap.ref, { trocoConcluido: Boolean(isTrocoOk) });
                }
            }
        } catch (e) {
            console.warn('Aviso ao sincronizar trocoConcluido em events da Logística:', e.message);
        }
    }

    await batch.commit();
    costTablesCache = { data: null, fetchedAt: 0 };

    return {
        updatedCount: matchedDocs.length,
        updatedIds: matchedDocs.map(d => String(d._docId))
    };
}

router.syncTrocoStatusToLogistica = syncTrocoStatusToLogistica;

module.exports = router;
