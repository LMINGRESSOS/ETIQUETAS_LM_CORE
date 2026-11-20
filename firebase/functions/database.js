const admin = require('firebase-admin');
const bcrypt = require('bcrypt');
const { FieldValue } = require('firebase-admin/firestore');

// Cache em memÃ³ria para JOINs
const joinCache = new Map();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutos

// Inicializar Firebase Admin SDK
admin.initializeApp();
const firestore = admin.firestore();

class Database {
    constructor() {
        this.db = firestore;
        // Removido this.initialize() no construtor para evitar timeout e gRPC hanging durante o firebase deploy
    }

    // ============ Cache Persistente no Firestore ============
    // Sobrevive a cold starts do Cloud Functions (diferente do cache em memória)

    async getCachedData(cacheKey, ttlMs, fetchFn) {
        const cacheRef = this.db.collection('_cache').doc(cacheKey);
        try {
            const doc = await cacheRef.get();
            if (doc.exists) {
                const cached = doc.data();
                if (cached._cachedAt && cached._cachedAt.toDate) {
                    const elapsed = Date.now() - cached._cachedAt.toDate().getTime();
                    if (elapsed < ttlMs) {
                        // Cache válido — retorna sem ler a collection inteira
                        const result = { ...cached };
                        delete result._cachedAt;
                        return result;
                    }
                }
            }
        } catch (e) {
            console.warn('Erro ao ler cache:', e.message);
        }

        // Cache expirado ou inexistente — buscar dados frescos
        const freshData = await fetchFn();

        // Salvar no cache (async, não bloqueia resposta)
        cacheRef.set({ ...freshData, _cachedAt: FieldValue.serverTimestamp() }).catch(e => {
            console.warn('Erro ao salvar cache:', e.message);
        });

        return freshData;
    }

    async invalidateCache(cacheKey) {
        try {
            await this.db.collection('_cache').doc(cacheKey).delete();
        } catch (e) {
            // Silenciar — cache será recriado na próxima chamada
        }
    }

    // ============ Contadores Agregados ============
    // Mantém contadores em tempo real via FieldValue.increment()
    // Evita ler TODOS os documentos apenas para contar

    async incrementCounter(counterDocId, field, delta = 1) {
        const ref = this.db.collection('_aggregates').doc(counterDocId);
        try {
            await ref.set({ [field]: FieldValue.increment(delta) }, { merge: true });
        } catch (e) {
            console.warn('Erro ao incrementar contador:', e.message);
        }
    }

    async getCounters(counterDocId) {
        const ref = this.db.collection('_aggregates').doc(counterDocId);
        try {
            const doc = await ref.get();
            return doc.exists ? doc.data() : {};
        } catch (e) {
            console.warn('Erro ao ler contadores:', e.message);
            return {};
        }
    }

    async initialize() {
        try {
            await this.createDefaultUser();
        } catch (err) {
            console.error('Erro na inicializaÃ§Ã£o do banco:', err);
        }
    }

    async createDefaultUser() {
        const username = 'admin';
        const password = 'admin123';

        const usersRef = this.db.collection('users');
        const snapshot = await usersRef.where('username', '==', username).get();

        if (snapshot.empty) {
            const passwordHash = await bcrypt.hash(password, 10);
            await usersRef.add({
                username,
                password_hash: passwordHash,
                role: 'master',
                created_at: FieldValue.serverTimestamp()
            });
            console.log('UsuÃ¡rio master padrÃ£o criado com sucesso.');
        }
    }

    // ============ Helpers compatÃ­veis com a interface SQLite ============

    // INSERT: retorna { id, changes }
    async run(sql, params = []) {
        // Parse da instruÃ§Ã£o SQL para determinar a operaÃ§Ã£o
        const trimmed = sql.trim().toUpperCase();

        if (trimmed.startsWith('INSERT INTO')) {
            return this._handleInsert(sql, params);
        } else if (trimmed.startsWith('UPDATE')) {
            return this._handleUpdate(sql, params);
        } else if (trimmed.startsWith('DELETE')) {
            return this._handleDelete(sql, params);
        } else if (trimmed.startsWith('ALTER') || trimmed.startsWith('CREATE')) {
            // Ignorar DDL (Firestore nÃ£o precisa)
            return { id: null, changes: 0 };
        }

        console.warn('SQL nÃ£o suportado no Firestore:', sql);
        return { id: null, changes: 0 };
    }

    async _handleInsert(sql, params) {
        const tableMatch = sql.match(/INSERT\s+INTO\s+(\w+)/i);
        if (!tableMatch) throw new Error('Tabela nÃ£o encontrada no INSERT: ' + sql);
        const table = tableMatch[1];

        const colsMatch = sql.match(/\(([^)]+)\)\s*VALUES/i);
        if (!colsMatch) throw new Error('Colunas nÃ£o encontradas no INSERT: ' + sql);

        const columns = colsMatch[1].split(',').map(c => c.trim());
        
        const valsMatch = sql.match(/VALUES\s*\(([^)]+)\)/i);
        if (!valsMatch) throw new Error('VALUES nÃ£o encontrados no INSERT: ' + sql);
        const vals = valsMatch[1].split(',').map(v => v.trim());

        const data = {};
        let paramIndex = 0;

        columns.forEach((col, i) => {
            if (vals[i] === '?') {
                const paramVal = params[paramIndex++];
                data[col] = paramVal === undefined ? null : paramVal;
            } else if (vals[i].toUpperCase() === 'CURRENT_TIMESTAMP') {
                data[col] = FieldValue.serverTimestamp();
            } else if (vals[i].toUpperCase() === 'NULL') {
                data[col] = null;
            } else {
                let v = vals[i].replace(/^'|'$/g, '');
                if (!isNaN(v) && v !== '') v = Number(v);
                data[col] = v;
            }
        });

        // Adicionar timestamps
        if (!data.created_at) data.created_at = FieldValue.serverTimestamp();
        if (table === 'labels' && !data.updated_at) data.updated_at = FieldValue.serverTimestamp();
        if (table === 'audit_logs' && !data.timestamp) data.timestamp = FieldValue.serverTimestamp();

        // Obter próximo ID auto-incrementado
        const nextId = await this._getNextId(table);
        data._numericId = nextId;

        const docRef = await this.db.collection(table).add(data);
        const returnedId = (data.id !== undefined && data.id !== null) ? data.id : nextId;

        return { id: returnedId, lastID: returnedId, changes: 1, _docId: docRef.id };
    }

    _splitSetClauses(setStr) {
        const clauses = [];
        let depth = 0;
        let inQuote = false;
        let last = 0;
        for (let i = 0; i < setStr.length; i++) {
            const ch = setStr[i];
            if (ch === "'") { inQuote = !inQuote; continue; }
            if (inQuote) continue;
            if (ch === '(') depth++;
            else if (ch === ')') depth--;
            else if (ch === ',' && depth === 0) {
                clauses.push(setStr.slice(last, i).trim());
                last = i + 1;
            }
        }
        if (last < setStr.length) clauses.push(setStr.slice(last).trim());
        return clauses.filter(Boolean);
    }

    async _commitInBatches(docs, fn) {
        const CHUNK = 450;
        for (let i = 0; i < docs.length; i += CHUNK) {
            const batch = this.db.batch();
            docs.slice(i, i + CHUNK).forEach(doc => fn(batch, doc));
            await batch.commit();
        }
    }

    async _handleUpdate(sql, params) {
        const tableMatch = sql.match(/UPDATE\s+(\w+)\s+SET/i);
        if (!tableMatch) throw new Error('Tabela não encontrada no UPDATE: ' + sql);
        const table = tableMatch[1];

        // Extrair WHERE clause para encontrar o documento
        const whereMatch = sql.match(/WHERE\s+(.+)$/is);
        if (!whereMatch) throw new Error('WHERE não encontrado no UPDATE: ' + sql);

        const setMatch = sql.match(/SET\s+(.+?)\s+WHERE/is);
        if (!setMatch) throw new Error('SET não encontrado no UPDATE: ' + sql);

        const setClauses = this._splitSetClauses(setMatch[1]);
        const updateData = {};

        // Contar placeholders no SET
        let paramIndex = 0;
        setClauses.forEach(clause => {
            const eqIdx = clause.indexOf('=');
            if (eqIdx === -1) return;
            const col = clause.slice(0, eqIdx).trim();
            const val = clause.slice(eqIdx + 1).trim();
            if (val === '?') {
                const paramVal = params[paramIndex++];
                updateData[col] = paramVal === undefined ? null : paramVal;
            } else if (val && /COALESCE/i.test(val)) {
                // COALESCE(?, coluna) -> usar o param se não for null/undefined
                const paramVal = params[paramIndex++];
                if (paramVal !== null && paramVal !== undefined) {
                    updateData[col] = paramVal;
                }
            } else if (val.toUpperCase() === 'CURRENT_TIMESTAMP') {
                updateData[col] = FieldValue.serverTimestamp();
            } else if (val && val.includes('+ 1')) {
                updateData[col] = FieldValue.increment(1);
            } else if (val.toUpperCase() === 'NULL') {
                updateData[col] = null;
            } else if (val && /^'(.*)'$/s.test(val)) {
                // Literal string (inclusive string vazia '')
                updateData[col] = val.match(/^'(.*)'$/s)[1];
            } else if (val && /^-?\d+(?:\.\d+)?$/.test(val)) {
                // Literal numérico (inteiro, negativo ou decimal)
                updateData[col] = Number(val);
            }
        });

        // Parse WHERE para encontrar documentos
        const whereParams = params.slice(paramIndex);
        const docs = await this._findByWhere(table, whereMatch[1], whereParams);

        if (docs.length === 0) return { changes: 0 };

        await this._commitInBatches(docs, (batch, doc) => {
            batch.update(doc.ref, updateData);
        });

        return { changes: docs.length };
    }

    async _handleDelete(sql, params) {
        const tableMatch = sql.match(/DELETE\s+FROM\s+(\w+)/i);
        if (!tableMatch) throw new Error('Tabela não encontrada no DELETE: ' + sql);
        const table = tableMatch[1];

        const whereMatch = sql.match(/WHERE\s+(.+)$/is);
        if (!whereMatch) return { changes: 0 };

        const docs = await this._findByWhere(table, whereMatch[1], params);

        if (docs.length === 0) return { changes: 0 };

        await this._commitInBatches(docs, (batch, doc) => {
            batch.delete(doc.ref);
        });

        return { changes: docs.length };
    }

    // Buscar um Ãºnico registro
    async get(sql, params = []) {
        const rows = await this.all(sql, params);
        return rows.length > 0 ? rows[0] : undefined;
    }

    // Buscar mÃºltiplos registros
    async all(sql, params = []) {
        const tableMatch = sql.match(/FROM\s+(\w+)\s*/i);
        if (!tableMatch) throw new Error('Tabela nÃ£o encontrada: ' + sql);
        const mainTable = tableMatch[1];

        // Detectar JOINs
        const joins = [];
        const joinRegex = /(?:LEFT\s+)?JOIN\s+(\w+)\s+(\w+)\s+ON\s+(\w+)\.(\w+)\s*=\s*(\w+)\.(\w+)/gi;
        let joinMatch;
        while ((joinMatch = joinRegex.exec(sql)) !== null) {
            joins.push({
                table: joinMatch[1],
                alias: joinMatch[2],
                leftAlias: joinMatch[3],
                leftCol: joinMatch[4],
                rightAlias: joinMatch[5],
                rightCol: joinMatch[6],
                isLeft: /^LEFT\s+/i.test(joinMatch[0])  // Verifica se o match comeÃ§a com LEFT
            });
        }

        // Detectar alias da tabela principal
        const mainAliasMatch = sql.match(new RegExp(`FROM\\s+${mainTable}\\s+(\\w+)`, 'i'));
        const mainAlias = mainAliasMatch ? mainAliasMatch[1] : mainTable;

        // Extrair campos do SELECT para projeção (evitar baixar megabytes do Firestore à toa)
        const selectMatch = sql.match(/SELECT\s+(.+?)\s+FROM/is);
        let projectFields = [];
        const aggregates = [];
        if (selectMatch) {
            const rawFields = selectMatch[1].split(',').map(s => s.trim());
            for (const f of rawFields) {
                const aggMatch = f.match(/^(COUNT|SUM|AVG|MIN|MAX)\s*\(\s*(\*|[\w.]+)\s*\)(?:\s+AS\s+(\w+))?$/i);
                if (aggMatch) {
                    const fn = aggMatch[1].toUpperCase();
                    const col = aggMatch[2] === '*' ? '*' : (aggMatch[2].includes('.') ? aggMatch[2].split('.')[1] : aggMatch[2]);
                    const alias = aggMatch[3] || `${fn.toLowerCase()}_${col === '*' ? 'all' : col}`;
                    aggregates.push({ fn, col, alias });
                    if (col !== '*') projectFields.push(col);
                    continue;
                }
                if (f.includes(' as ') || f.includes(' AS ')) {
                    const parts = f.split(/\s+as\s+/i);
                    const rawCol = parts[0].trim();
                    const fieldName = rawCol.includes('.') ? rawCol.split('.')[1] : rawCol;
                    if (/^[A-Za-z_]\w*$/.test(fieldName)) projectFields.push(fieldName);
                    continue;
                }
                if (f === '*' || f.endsWith('.*')) {
                    projectFields = [];
                    break;
                }
                const fieldName = f.includes('.') ? f.split('.')[1] : f;
                projectFields.push(fieldName);
            }
        }

        // Construir query Firestore
        let query = this.db.collection(mainTable);
        // Projeção (select) é aplicada mais abaixo, depois do parse do WHERE, para incluir também
        // os campos usados em filtros em memória / ORDER BY / JOIN (ver extraFields).
        let extraFields = [];

        // Parse WHERE, GROUP BY, ORDER BY, LIMIT
        const whereMatch = sql.match(/WHERE\s+(.+?)(?:\s+GROUP\s+BY|\s+ORDER\s+BY|\s+LIMIT|\s*$)/is);
        const groupMatch = sql.match(/GROUP\s+BY\s+([\w.]+)/i);
        const orderMatch = sql.match(/ORDER\s+BY\s+([\w.]+)\s*(ASC|DESC)?/i);
        const limitMatch = sql.match(/LIMIT\s+(\d+)/i);
        
        let snapshot;
        let usedFallback = false;
        let conditions = { filters: [], memoryFilters: [] };
        let neededFields = null;

        try {
            if (whereMatch) {
                conditions = this._parseWhereConditions(whereMatch[1], params);
                for (const cond of conditions.filters) {
                    if (cond.field && cond.op && cond.value !== undefined) {
                        query = query.where(cond.field, cond.op, cond.value);
                    }
                }
            }

            // Projeção: além dos campos do SELECT, baixar também os campos usados nos filtros em memória
            // (IS NULL, LIKE, OR...), no GROUP BY, no ORDER BY e no JOIN.
            if (projectFields.length > 0) {
                const needed = new Set(projectFields);
                needed.add('_numericId');
                const extra = new Set();
                this._collectFilterFields(conditions.memoryFilters, extra);
                for (const c of conditions.filters) {
                    if (c.field) extra.add(c.field);
                }
                if (groupMatch) {
                    extra.add(groupMatch[1].includes('.') ? groupMatch[1].split('.')[1] : groupMatch[1]);
                }
                if (orderMatch) {
                    extra.add(orderMatch[1].includes('.') ? orderMatch[1].split('.')[1] : orderMatch[1]);
                }
                for (const j of joins) {
                    if (j.leftAlias === mainAlias) extra.add(j.leftCol);
                }
                for (const f of extra) {
                    if (!needed.has(f) && f !== 'id' && f !== '_docId' && /^[A-Za-z_]\w*$/.test(f)) {
                        needed.add(f);
                        extraFields.push(f);
                    }
                }
                neededFields = Array.from(needed);
                query = query.select(...neededFields);
            }

            // Só aplicar LIMIT diretamente no Firestore quando NÃO houver filtros em memória,
            // agregações/GROUP BY ou ORDER BY em memória (evita truncar documentos por Doc ID aleatório antes de filtrar/ordenar).
            if (limitMatch && (!conditions.memoryFilters || conditions.memoryFilters.length === 0) && !groupMatch && aggregates.length === 0) {
                const requestedLimit = parseInt(limitMatch[1], 10);
                if (!orderMatch) {
                    query = query.limit(requestedLimit);
                } else {
                    const rawOrderField = orderMatch[1].includes('.') ? orderMatch[1].split('.')[1] : orderMatch[1];
                    const dbOrderField = rawOrderField === 'id' ? '_numericId' : rawOrderField;
                    const orderDir = (orderMatch[2] || 'ASC').toLowerCase();
                    const filterFields = new Set(conditions.filters.map(f => f.field));
                    if (filterFields.size === 0 || (filterFields.size === 1 && filterFields.has(dbOrderField))) {
                        query = query.orderBy(dbOrderField, orderDir).limit(requestedLimit);
                    }
                }
            }

            snapshot = await query.get();
        } catch (err) {
            // Fallback inteligente: quando falha por falta de índice composto (ex: 2 campos no WHERE),
            // mantém o filtro de campo único mais seletivo (que usa índice automático do Firestore) e filtra o resto em memória.
            console.warn('Query Firestore falhou, usando fallback de campo único:', err.message);
            let fallbackQuery = this.db.collection(mainTable);
            if (conditions.filters && conditions.filters.length > 0) {
                const eqFilter = conditions.filters.find(c => c.op === '==' || c.op === 'in');
                if (eqFilter) {
                    fallbackQuery = fallbackQuery.where(eqFilter.field, eqFilter.op, eqFilter.value);
                } else {
                    const firstField = conditions.filters[0].field;
                    for (const c of conditions.filters.filter(f => f.field === firstField)) {
                        fallbackQuery = fallbackQuery.where(c.field, c.op, c.value);
                    }
                }
            }
            if (neededFields && neededFields.length > 0) {
                fallbackQuery = fallbackQuery.select(...neededFields);
            }
            snapshot = await fallbackQuery.get();
            usedFallback = true;
        }

        let results = snapshot.docs.map(doc => {
            const data = doc.data();
            const converted = {};
            for (const [k, v] of Object.entries(data)) {
                converted[k] = (v && typeof v === 'object' && typeof v.toDate === 'function') ? v.toDate().toISOString() : v;
            }
            return {
                ...converted,
                id: converted._numericId || converted.id || doc.id,
                _docId: doc.id
            };
        });

        // Filtros em memória para condições complexas (LIKE, DATE, etc.)
        if (whereMatch) {
            // Se usou fallback, aplicar TAMBÉM os filtros nativos em memória
            if (usedFallback && conditions.filters.length > 0) {
                results = results.filter(row => {
                    return conditions.filters.every(cond => {
                        let val = cond.field === '_numericId' ? (row._numericId || row.id) : row[cond.field];
                        let target = cond.value;
                        if (target instanceof Date) {
                            target = target.getTime();
                            if (val && typeof val.toDate === 'function') {
                                val = val.toDate().getTime();
                            } else if (val !== null && val !== undefined) {
                                const t = new Date(val).getTime();
                                val = isNaN(t) ? undefined : t;
                            }
                            if (val === null || val === undefined) return false;
                        }
                        if (cond.op === '==') return String(val) === String(target);
                        if (cond.op === '!=') return val !== undefined && String(val) !== String(target);
                        if (cond.op === '>=') return val >= target;
                        if (cond.op === '<=') return val <= target;
                        if (cond.op === '>') return val > target;
                        if (cond.op === '<') return val < target;
                        if (cond.op === 'funcEq') {
                            let fVal = String(val);
                            let cVal = String(cond.value);
                            if (cond.func === 'lower') {
                                fVal = fVal.toLowerCase();
                                cVal = cVal.toLowerCase();
                            }
                            return fVal === cVal;
                        }
                        if (cond.op === 'in') {
                            return cond.value.some(v => String(v) === String(val));
                        }
                        return true;
                    });
                });
            }

            results = this._applyInMemoryFilters(results, conditions.memoryFilters);
        }

        // Resolver JOINs em memória
        if (joins.length > 0) {
            results = await this._resolveJoins(results, joins, mainAlias);
        }

        // Resolver GROUP BY e funções de agregação (COUNT, SUM, AVG, MIN, MAX) em memória
        if (groupMatch || aggregates.length > 0) {
            const groupField = groupMatch ? (groupMatch[1].includes('.') ? groupMatch[1].split('.')[1] : groupMatch[1]) : null;
            const groups = new Map();
            for (const row of results) {
                const gKey = groupField ? String(row[groupField] ?? '') : '__ALL__';
                if (!groups.has(gKey)) groups.set(gKey, []);
                groups.get(gKey).push(row);
            }
            if (!groupField && groups.size === 0) {
                groups.set('__ALL__', []);
            }
            const aggResults = [];
            for (const [, groupRows] of groups.entries()) {
                const base = groupRows[0] ? { ...groupRows[0] } : {};
                for (const agg of aggregates) {
                    if (agg.fn === 'COUNT') {
                        base[agg.alias] = agg.col === '*' ? groupRows.length : groupRows.filter(r => r[agg.col] !== null && r[agg.col] !== undefined).length;
                    } else if (agg.fn === 'SUM') {
                        base[agg.alias] = groupRows.reduce((acc, r) => acc + (Number(r[agg.col]) || 0), 0);
                    } else if (agg.fn === 'AVG') {
                        base[agg.alias] = groupRows.length ? groupRows.reduce((acc, r) => acc + (Number(r[agg.col]) || 0), 0) / groupRows.length : 0;
                    } else if (agg.fn === 'MIN') {
                        const vals = groupRows.map(r => r[agg.col]).filter(v => v !== null && v !== undefined);
                        base[agg.alias] = vals.length ? vals.reduce((a, b) => (a < b ? a : b)) : null;
                    } else if (agg.fn === 'MAX') {
                        const vals = groupRows.map(r => r[agg.col]).filter(v => v !== null && v !== undefined);
                        base[agg.alias] = vals.length ? vals.reduce((a, b) => (a > b ? a : b)) : null;
                    }
                }
                aggResults.push(base);
            }
            results = aggResults;
        }

        // ORDER BY em memória (timestamps já estão normalizados como string ISO)
        if (orderMatch) {
            const orderField = orderMatch[1].includes('.') ? orderMatch[1].split('.')[1] : orderMatch[1];
            const orderDir = (orderMatch[2] || 'ASC').toUpperCase();
            results.sort((a, b) => {
                const aVal = a[orderField];
                const bVal = b[orderField];
                if (aVal === bVal) return 0;
                if (aVal === null || aVal === undefined) return 1;
                if (bVal === null || bVal === undefined) return -1;
                const cmp = aVal < bVal ? -1 : 1;
                return orderDir === 'DESC' ? -cmp : cmp;
            });
        }

        // LIMIT em memória
        if (limitMatch) {
            results = results.slice(0, parseInt(limitMatch[1], 10));
        }

        // Remover campos que só foram baixados para filtros/ORDER BY/JOIN (não estavam no SELECT)
        if (extraFields.length > 0) {
            results = results.map(row => {
                const r = { ...row };
                for (const f of extraFields) delete r[f];
                return r;
            });
        }

        // Converter timestamps remanescentes e limpar campos internos (_numericId, _docId)
        results = results.map(row => this._convertTimestamps(row));

        return results;
    }

    _parseWhereConditions(whereStr, params) {
        const filters = [];       // Para Firestore nativo
        const memoryFilters = []; // Para filtragem em memÃ³ria
        let paramCount = 0;

        // Remover "1=1 AND" se existir
        whereStr = whereStr.replace(/1\s*=\s*1\s*AND\s*/gi, '').trim();
        if (whereStr === '1=1' || whereStr === '') {
            return { filters, memoryFilters, paramCount };
        }

        // OR no nível superior (sem parênteses), ex: "a IS NULL OR a = ''": pela precedência SQL o WHERE
        // inteiro é uma disjunção — avaliar tudo em memória.
        if (this._splitTopLevel(whereStr, 'OR').length > 1) {
            const state = { idx: paramCount };
            memoryFilters.push(this._parseExpr(whereStr, params, state));
            paramCount = state.idx;
            return { filters, memoryFilters, paramCount };
        }

        // Dividir por AND (somente no nível superior — não dentro de parênteses/aspas)
        const parts = this._splitTopLevel(whereStr, 'AND');

        for (const part of parts) {
            const trimmed = part.trim();

            // Grupos entre parênteses com OR: (a = ? OR a IS NULL OR a = '' OR b LIKE ? ...)
            // Precisa vir ANTES dos matchers de IS NULL/LIKE/DATE (não ancorados), senão eles capturam
            // só um pedaço do grupo e dessincronizam os parâmetros "?".
            if (trimmed.startsWith('(') && /\s+OR\s+/i.test(trimmed)) {
                const state = { idx: paramCount };
                const expr = this._parseExpr(trimmed, params, state);
                memoryFilters.push(expr);
                paramCount = state.idx;

                // Otimização: se o grupo OR for uma disjunção simples de igualdades no MESMO campo
                // (ex: (l.status = ? OR l.status = ?)), também enviar como filtro 'in' ao Firestore
                // caso ainda não exista filtro 'in' na query.
                if (expr.op === 'or' && Array.isArray(expr.conditions) && expr.conditions.length <= 30 && !filters.some(f => f.op === 'in')) {
                    const firstField = expr.conditions[0] && expr.conditions[0].field;
                    if (firstField && expr.conditions.every(c => c.op === '==' && c.field === firstField && c.value !== undefined)) {
                        const dbField = firstField === 'id' ? '_numericId' : firstField;
                        const vals = expr.conditions.map(c => (firstField === 'id' && /^\d+$/.test(String(c.value).trim())) ? Number(c.value) : c.value);
                        filters.push({ field: dbField, op: 'in', value: vals });
                    }
                }
                continue;
            }

            // Subconsultas (EXISTS/NOT EXISTS/IN (SELECT...)) não são suportadas: ignorar a condição
            // (consumindo os "?" dela) em vez de extrair pedaços aleatórios dela.
            if (/\bSELECT\b/i.test(trimmed)) {
                console.warn('Subconsulta não suportada no WHERE (condição ignorada):', trimmed.substring(0, 120));
                paramCount += (trimmed.match(/\?/g) || []).length;
                continue;
            }

            // Constante: "1 = 0" (sempre falso) / "1 = 1" (sempre verdadeiro)
            const constMatch = trimmed.match(/^(\d+)\s*=\s*(\d+)$/);
            if (constMatch) {
                if (Number(constMatch[1]) !== Number(constMatch[2])) {
                    memoryFilters.push({ op: 'const', value: false });
                }
                continue;
            }

            // Ignorar "1=1"
            if (trimmed === '1=1') continue;

            // Campo IS NULL
            const isNullMatch = trimmed.match(/^([\w.]+)\s+IS\s+NULL$/i);
            if (isNullMatch) {
                const field = isNullMatch[1].includes('.') ? isNullMatch[1].split('.')[1] : isNullMatch[1];
                memoryFilters.push({ field, op: 'isNull' });
                continue;
            }

            // Campo IS NOT NULL
            const isNotNullMatch = trimmed.match(/^([\w.]+)\s+IS\s+NOT\s+NULL$/i);
            if (isNotNullMatch) {
                const field = isNotNullMatch[1].includes('.') ? isNotNullMatch[1].split('.')[1] : isNotNullMatch[1];
                memoryFilters.push({ field, op: 'isNotNull' });
                continue;
            }

            // LIKE
            const likeMatch = trimmed.match(/^([\w.]+)\s+LIKE\s+\?$/i);
            if (likeMatch) {
                const field = likeMatch[1].includes('.') ? likeMatch[1].split('.')[1] : likeMatch[1];
                const val = params[paramCount++];
                memoryFilters.push({ field, op: 'like', value: val });
                continue;
            }

            // DATE() comparison (usando fuso BRT UTC-3 para limites diários)
            const dateMatch = trimmed.match(/^DATE\(([\w.]+)\)\s*(>=|<=|=|>|<)\s*(?:DATE\(\?\)|\?)$/i);
            if (dateMatch) {
                const field = dateMatch[1].includes('.') ? dateMatch[1].split('.')[1] : dateMatch[1];
                const op = dateMatch[2];
                const val = String(params[paramCount++] || '').trim();
                const datePart = val.includes('T') ? val.split('T')[0] : val;
                
                // Manter filtro em memória para garantir fallback e precisão exata em BRT (UTC-3)
                memoryFilters.push({ field, op: `date${op}`, value: datePart });
                
                // Otimização Firestore NATIVO (com margem de fuso horário UTC-3)
                if (op === '>=') {
                    filters.push({ field, op: '>=', value: new Date(val.includes('T') ? val : `${datePart}T00:00:00.000Z`) });
                } else if (op === '>') {
                    filters.push({ field, op: '>', value: new Date(val.includes('T') ? val : `${datePart}T23:59:59.999-03:00`) });
                } else if (op === '<=') {
                    filters.push({ field, op: '<=', value: new Date(val.includes('T') ? val : `${datePart}T23:59:59.999-03:00`) });
                } else if (op === '<') {
                    filters.push({ field, op: '<', value: new Date(val.includes('T') ? val : `${datePart}T00:00:00.000Z`) });
                } else if (op === '=') {
                    filters.push({ field, op: '>=', value: new Date(`${datePart}T00:00:00.000Z`) });
                    filters.push({ field, op: '<=', value: new Date(`${datePart}T23:59:59.999-03:00`) });
                }
                continue;
            }

            // Function wrapper equality: LOWER(field) = ?
            const funcEqMatch = trimmed.match(/^(\w+)\(([\w.]+)\)\s*=\s*\?$/i);
            if (funcEqMatch) {
                const func = funcEqMatch[1].toLowerCase();
                let field = funcEqMatch[2].includes('.') ? funcEqMatch[2].split('.')[1] : funcEqMatch[2];
                let val = params[paramCount++];
                memoryFilters.push({ field, op: 'funcEq', func, value: val });
                continue;
            }

            // IN clause: field IN (?, ?, ?) ou field IN ('a', 'b')
            const inMatch = trimmed.match(/^([\w.]+)\s+IN\s*\(([^)]+)\)$/i);
            if (inMatch) {
                const field = inMatch[1].includes('.') ? inMatch[1].split('.')[1] : inMatch[1];
                const count = (inMatch[2].match(/\?/g) || []).length;
                let values = [];
                if (count > 0) {
                    values = params.slice(paramCount, paramCount + count);
                    paramCount += count;
                } else {
                    // Literais dentro do IN ('a', 'b', 1, 2)
                    values = inMatch[2].split(',').map(s => {
                        const t = s.trim();
                        if (/^'(.*)'$/.test(t)) return t.slice(1, -1);
                        if (/^-?\d+(?:\.\d+)?$/.test(t)) return Number(t);
                        return t;
                    });
                }
                if (values.length > 0) {
                    const isNumericIds = field === 'id' && values.every(v => /^\d+$/.test(String(v).trim()));
                    const dbField = isNumericIds ? '_numericId' : field;
                    const mappedValues = isNumericIds ? values.map(v => Number(v)) : values;
                    if (values.length <= 30 && !filters.some(f => f.op === 'in')) {
                        filters.push({ field: dbField, op: 'in', value: mappedValues });
                    }
                    memoryFilters.push({ field, op: 'in', value: mappedValues });
                }
                continue;
            }

            // Simple equality: field = ?
            const eqMatch = trimmed.match(/^([\w.]+)\s*=\s*\?$/);
            if (eqMatch) {
                let field = eqMatch[1].includes('.') ? eqMatch[1].split('.')[1] : eqMatch[1];
                let val = params[paramCount++];

                if (field === 'id') {
                    const strVal = String(val ?? '').trim();
                    if (/^\d+$/.test(strVal)) {
                        const numVal = Number(strVal);
                        filters.push({ field: '_numericId', op: '==', value: numVal });
                        memoryFilters.push({ field: 'id', op: '==', value: numVal });
                    } else {
                        // UUID ou Firestore Doc ID
                        memoryFilters.push({ field: 'id', op: '==', value: strVal });
                    }
                } else {
                    filters.push({ field, op: '==', value: val });
                    memoryFilters.push({ field, op: '==', value: val });
                }
                continue;
            }

            // Comparison com placeholder: field >= ?, field <= ?, field != ?, field <> ?
            const cmpMatch = trimmed.match(/^([\w.]+)\s*(>=|<=|!=|<>|>|<)\s*\?$/);
            if (cmpMatch) {
                const field = cmpMatch[1].includes('.') ? cmpMatch[1].split('.')[1] : cmpMatch[1];
                const op = cmpMatch[2] === '<>' ? '!=' : cmpMatch[2];
                const val = params[paramCount++];
                if (field === 'id') {
                    const strVal = String(val ?? '').trim();
                    const numVal = /^\d+$/.test(strVal) ? Number(strVal) : strVal;
                    if (typeof numVal === 'number') {
                        filters.push({ field: '_numericId', op, value: numVal });
                    }
                    memoryFilters.push({ field: 'id', op, value: numVal });
                } else {
                    filters.push({ field, op, value: val });
                    memoryFilters.push({ field, op, value: val });
                }
                continue;
            }

            // Literal string: field = 'valor' ou field != 'valor'
            const strLitMatch = trimmed.match(/^([\w.]+)\s*(=|!=|<>)\s*'([^']*)'$/);
            if (strLitMatch) {
                const field = strLitMatch[1].includes('.') ? strLitMatch[1].split('.')[1] : strLitMatch[1];
                const op = strLitMatch[2] === '=' ? '==' : '!=';
                const val = strLitMatch[3];
                if (op === '==' && field !== 'id' && val !== '') {
                    filters.push({ field, op: '==', value: val });
                }
                memoryFilters.push({ field, op, value: val });
                continue;
            }

            // Literal numérico: field = 123 ou field != 123
            const numLitMatch = trimmed.match(/^([\w.]+)\s*(=|!=|<>|>=|<=|>|<)\s*(-?\d+(?:\.\d+)?)$/);
            if (numLitMatch) {
                const field = numLitMatch[1].includes('.') ? numLitMatch[1].split('.')[1] : numLitMatch[1];
                const rawOp = numLitMatch[2];
                const val = Number(numLitMatch[3]);
                if (rawOp === '=' || rawOp === '!=' || rawOp === '<>') {
                    memoryFilters.push({ field, op: rawOp === '=' ? 'numEq' : 'numNe', value: val });
                } else {
                    memoryFilters.push({ field, op: rawOp, value: val });
                }
                continue;
            }
        }

        return { filters, memoryFilters, paramCount };
    }

    _applyInMemoryFilters(results, memoryFilters) {
        for (const filter of memoryFilters) {
            if (filter.op === 'or' || filter.op === 'and') {
                results = results.filter(row => this._evalCondition(row, filter));
            } else if (filter.op === 'const') {
                if (!filter.value) results = [];
            } else if (filter.op === 'isNull') {
                results = results.filter(row => row[filter.field] === null || row[filter.field] === undefined);
            } else if (filter.op === 'isNotNull') {
                results = results.filter(row => row[filter.field] !== null && row[filter.field] !== undefined);
            } else if (filter.op === 'in') {
                const arr = filter.value || filter.values || [];
                results = results.filter(row => arr.map(v => String(v)).includes(String(row[filter.field])));
            } else if (filter.op === '==') {
                results = results.filter(row => String(row[filter.field]) === String(filter.value));
            } else if (filter.op === 'like') {
                results = results.filter(row => this._matchLike(row[filter.field], filter.value));
            } else if (filter.op === 'funcEq') {
                results = results.filter(row => {
                    let fVal = String(row[filter.field] || '');
                    let cVal = String(filter.value || '');
                    if (filter.func === 'lower') {
                        fVal = fVal.toLowerCase();
                        cVal = cVal.toLowerCase();
                    }
                    return fVal === cVal;
                });
            } else if (filter.op === 'unsupported') {
                results = [];
            } else if (filter.op === '!=') {
                // SQL: NULL != x não é verdadeiro
                results = results.filter(row => {
                    const v = row[filter.field];
                    return v !== null && v !== undefined && String(v) !== String(filter.value);
                });
            } else if (filter.op === '>=' || filter.op === '<=' || filter.op === '>' || filter.op === '<') {
                results = results.filter(row => {
                    let v = row[filter.field];
                    if (v === null || v === undefined) return false;
                    let target = filter.value;
                    if (target instanceof Date) {
                        target = target.getTime();
                        v = (v && typeof v.toDate === 'function') ? v.toDate().getTime() : new Date(v).getTime();
                        if (isNaN(v)) return false;
                    } else if (v && typeof v.toDate === 'function') {
                        v = v.toDate().toISOString();
                    }
                    if (filter.op === '>=') return v >= target;
                    if (filter.op === '<=') return v <= target;
                    if (filter.op === '>') return v > target;
                    return v < target;
                });
            } else if (filter.op === 'numEq' || filter.op === 'numNe') {
                // Literal numérico (ex: is_total = 1). Aceita 1/'1'/true; NULL/'' nunca casam.
                results = results.filter(row => {
                    const v = row[filter.field];
                    if (v === null || v === undefined || v === '') return false;
                    const eq = Number(v) === filter.value;
                    return filter.op === 'numEq' ? eq : !eq;
                });
            } else if (filter.op.startsWith('date')) {
                const op = filter.op.replace('date', '');
                results = results.filter(row => {
                    const rowDate = this._toDateString(row[filter.field]);
                    const filterDate = filter.value;
                    if (!rowDate) return false;
                    if (op === '>=') return rowDate >= filterDate;
                    if (op === '<=') return rowDate <= filterDate;
                    if (op === '=') return rowDate === filterDate;
                    if (op === '>') return rowDate > filterDate;
                    if (op === '<') return rowDate < filterDate;
                    return true;
                });
            }
        }
        return results;
    }

    // ============ Parser de expressões com OR/AND/parênteses (avaliadas em memória) ============

    // Avalia um nó (or/and/folha) para uma linha
    _evalCondition(row, cond) {
        if (cond.op === 'or') return cond.conditions.some(c => this._evalCondition(row, c));
        if (cond.op === 'and') return cond.conditions.every(c => this._evalCondition(row, c));
        return this._applyInMemoryFilters([row], [cond]).length > 0;
    }

    // Divide "str" pela palavra-chave (AND/OR) apenas no nível superior (fora de parênteses e aspas)
    _splitTopLevel(str, keyword) {
        const parts = [];
        const re = new RegExp(`^\\s+${keyword}\\s+`, 'i');
        let depth = 0;
        let inQuote = false;
        let last = 0;
        for (let i = 0; i < str.length; i++) {
            const ch = str[i];
            if (ch === "'") { inQuote = !inQuote; continue; }
            if (inQuote) continue;
            if (ch === '(') depth++;
            else if (ch === ')') depth--;
            else if (depth === 0 && /\s/.test(ch)) {
                const m = str.slice(i).match(re);
                if (m) {
                    parts.push(str.slice(last, i));
                    i += m[0].length - 1;
                    last = i + 1;
                }
            }
        }
        parts.push(str.slice(last));
        return parts;
    }

    // Remove parênteses externos que envolvem a expressão inteira: "((a OR b))" -> "a OR b"
    _stripOuterParens(str) {
        let s = str.trim();
        while (s.startsWith('(') && s.endsWith(')')) {
            let depth = 0;
            let inQuote = false;
            let wrapsAll = true;
            for (let i = 0; i < s.length; i++) {
                const ch = s[i];
                if (ch === "'") { inQuote = !inQuote; continue; }
                if (inQuote) continue;
                if (ch === '(') depth++;
                else if (ch === ')') {
                    depth--;
                    if (depth === 0 && i < s.length - 1) { wrapsAll = false; break; }
                }
            }
            if (!wrapsAll) break;
            s = s.slice(1, -1).trim();
        }
        return s;
    }

    // Converte uma expressão (com OR/AND/parênteses) em árvore de condições para avaliação em memória.
    // state.idx = índice do próximo parâmetro "?" (consumido da esquerda para a direita).
    _parseExpr(str, params, state) {
        const s = this._stripOuterParens(str);
        const orParts = this._splitTopLevel(s, 'OR');
        if (orParts.length > 1) {
            return { op: 'or', conditions: orParts.map(p => this._parseExpr(p, params, state)) };
        }
        const andParts = this._splitTopLevel(s, 'AND');
        if (andParts.length > 1) {
            return { op: 'and', conditions: andParts.map(p => this._parseExpr(p, params, state)) };
        }
        return this._parseLeaf(s, params, state);
    }

    _parseLeaf(s, params, state) {
        const fld = (name) => name.includes('.') ? name.split('.')[1] : name;
        const countParams = () => { state.idx += (s.match(/\?/g) || []).length; };
        let m;

        if (/\bSELECT\b/i.test(s)) { countParams(); return { op: 'unsupported' }; }
        if ((m = s.match(/^([\w.]+)\s+IS\s+NOT\s+NULL$/i))) return { field: fld(m[1]), op: 'isNotNull' };
        if ((m = s.match(/^([\w.]+)\s+IS\s+NULL$/i))) return { field: fld(m[1]), op: 'isNull' };
        if ((m = s.match(/^([\w.]+)\s+LIKE\s+\?$/i))) return { field: fld(m[1]), op: 'like', value: params[state.idx++] };
        if ((m = s.match(/^([\w.]+)\s+IN\s*\(([^)]*)\)$/i))) {
            const count = (m[2].match(/\?/g) || []).length;
            if (count > 0) {
                const values = params.slice(state.idx, state.idx + count);
                state.idx += count;
                return { field: fld(m[1]), op: 'in', value: values };
            }
            const litVals = m[2].split(',').map(x => {
                const t = x.trim();
                if (/^'(.*)'$/.test(t)) return t.slice(1, -1);
                if (/^-?\d+(?:\.\d+)?$/.test(t)) return Number(t);
                return t;
            });
            return { field: fld(m[1]), op: 'in', value: litVals };
        }
        if ((m = s.match(/^DATE\(([\w.]+)\)\s*(>=|<=|=|>|<)\s*(?:DATE\(\?\)|\?)$/i))) {
            return { field: fld(m[1]), op: `date${m[2]}`, value: params[state.idx++] };
        }
        if ((m = s.match(/^(\w+)\(([\w.]+)\)\s*=\s*\?$/i))) {
            return { field: fld(m[2]), op: 'funcEq', func: m[1].toLowerCase(), value: params[state.idx++] };
        }
        if ((m = s.match(/^([\w.]+)\s*(=|!=|<>|>=|<=|>|<)\s*\?$/))) {
            const op = m[2] === '=' ? '==' : (m[2] === '<>' ? '!=' : m[2]);
            return { field: fld(m[1]), op, value: params[state.idx++] };
        }
        if ((m = s.match(/^([\w.]+)\s*(=|!=|<>)\s*'([^']*)'$/))) {
            return { field: fld(m[1]), op: m[2] === '=' ? '==' : '!=', value: m[3] };
        }
        if ((m = s.match(/^([\w.]+)\s*(=|!=|<>)\s*(-?\d+(?:\.\d+)?)$/))) {
            if (/^\d+$/.test(m[1])) {
                const eq = Number(m[1]) === Number(m[3]);
                return { op: 'const', value: m[2] === '=' ? eq : !eq };
            }
            return { field: fld(m[1]), op: m[2] === '=' ? 'numEq' : 'numNe', value: Number(m[3]) };
        }

        console.warn('Condição não suportada dentro de grupo OR (tratada como falsa):', s.substring(0, 120));
        countParams();
        return { op: 'unsupported' };
    }

    // Coleta (recursivamente) os campos usados por filtros em memória
    _collectFilterFields(filters, set) {
        for (const f of filters || []) {
            if (f.conditions) this._collectFilterFields(f.conditions, set);
            else if (f.field) set.add(f.field);
        }
    }

    _matchLike(value, pattern) {
        if (value === null || value === undefined) return false;
        const str = String(value).toLowerCase();
        const p = String(pattern).toLowerCase().replace(/%/g, '');
        return str.includes(p);
    }

    _toDateString(value) {
        if (!value) return null;
        if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
            return value.trim();
        }
        if (value.toDate) value = value.toDate(); // Firestore Timestamp
        const d = new Date(value);
        if (isNaN(d.getTime())) return null;
        // Converter para fuso horário de Brasília (America/Sao_Paulo, UTC-3) antes de extrair YYYY-MM-DD
        const brt = new Date(d.getTime() - 3 * 60 * 60 * 1000);
        return brt.toISOString().split('T')[0];
    }

    async _resolveJoins(results, joins, mainAlias) {
        for (const join of joins) {
            const now = Date.now();
            let joinData;

            // Para tabelas pequenas como 'users', usar cache persistente no Firestore
            // Para outras tabelas, usar cache em memória
            if (join.table === 'users') {
                const cached = await this.getCachedData(`join_${join.table}`, 30 * 60 * 1000, async () => {
                    const snap = await this.db.collection(join.table).get();
                    const data = snap.docs.map(doc => ({
                        ...doc.data(),
                        id: doc.data()._numericId || doc.id,
                        _docId: doc.id
                    }));
                    return { rows: data };
                });
                joinData = cached.rows || [];
            } else {
                const cachedEntry = joinCache.get(join.table);
                if (cachedEntry && (now - cachedEntry.timestamp < CACHE_TTL)) {
                    joinData = cachedEntry.data;
                } else {
                    const snap = await this.db.collection(join.table).get();
                    joinData = snap.docs.map(doc => ({
                        ...doc.data(),
                        id: doc.data()._numericId || doc.id,
                        _docId: doc.id
                    }));
                    joinCache.set(join.table, { data: joinData, timestamp: now });
                }
            }

            const rightCol = join.rightCol;
            const leftCol = join.leftCol;

            results = results.map(row => {
                const match = joinData.find(jd => {
                    const jVal = jd[rightCol];
                    const rVal = row[leftCol];
                    return jVal !== undefined && rVal !== undefined && String(jVal) === String(rVal);
                });

                if (match) {
                    // Adicionar campos do JOIN com alias (ex: created_by_username)
                    const aliasedFields = {};
                    for (const [key, val] of Object.entries(match)) {
                        if (key !== 'id' && key !== '_docId' && key !== '_numericId') {
                            aliasedFields[`${key}`] = val;
                        }
                    }
                    // Mapear campos com alias da query
                    return { ...row, ...this._extractSelectAliases(row, match, join) };
                } else if (join.isLeft) {
                    return row;
                }
                return join.isLeft ? row : null;
            }).filter(Boolean);
        }

        return results;
    }

    _extractSelectAliases(row, joinRow, join) {
        // Mapeamento comum: u.username as created_by_username
        const result = {};
        if (join.table === 'users') {
            if (join.leftCol === 'created_by') {
                result.created_by_username = joinRow.username;
            } else if (join.leftCol === 'deleted_by') {
                result.deleted_by_username = joinRow.username;
            } else if (join.leftCol === 'user_id') {
                result.username = joinRow.username;
            }
        }
        return result;
    }

    async _findByWhere(table, whereStr, params) {
        const conditions = this._parseWhereConditions(whereStr, params);
        if (conditions.filters.length === 0 && conditions.memoryFilters.length === 0) {
            throw new Error('WHERE não suportado em UPDATE/DELETE (nenhuma condição reconhecida): ' + whereStr);
        }

        // Caso especial: busca por ID não numérico (UUID salvo em data.id ou Firestore doc.id)
        const nonNumericIdFilter = conditions.memoryFilters.find(f => f.field === 'id' && f.op === '==' && !/^\d+$/.test(String(f.value).trim()));
        let snapshotDocs = [];

        if (nonNumericIdFilter && conditions.filters.length === 0) {
            const targetId = String(nonNumericIdFilter.value).trim();
            const byIdSnap = await this.db.collection(table).where('id', '==', targetId).get();
            if (!byIdSnap.empty) {
                snapshotDocs = byIdSnap.docs;
            } else {
                const directDoc = await this.db.collection(table).doc(targetId).get();
                if (directDoc.exists) snapshotDocs = [directDoc];
            }
        } else {
            let query = this.db.collection(table);
            try {
                for (const cond of conditions.filters) {
                    if (cond.field && cond.op && cond.value !== undefined) {
                        query = query.where(cond.field, cond.op, cond.value);
                    }
                }
                const snap = await query.get();
                snapshotDocs = snap.docs;
            } catch (err) {
                let fallbackQuery = this.db.collection(table);
                const eqFilter = conditions.filters.find(c => c.op === '==' || c.op === 'in');
                if (eqFilter) {
                    fallbackQuery = fallbackQuery.where(eqFilter.field, eqFilter.op, eqFilter.value);
                } else if (conditions.filters.length > 0) {
                    const firstField = conditions.filters[0].field;
                    for (const c of conditions.filters.filter(f => f.field === firstField)) {
                        fallbackQuery = fallbackQuery.where(c.field, c.op, c.value);
                    }
                }
                const snap = await fallbackQuery.get();
                snapshotDocs = snap.docs;
            }
        }

        let results = snapshotDocs.map(doc => {
            const data = doc.data();
            const row = {
                ...data,
                id: data._numericId || data.id || doc.id,
                _docId: doc.id
            };
            return {
                ref: doc.ref,
                data,
                row,
                id: row.id
            };
        });

        if (conditions.memoryFilters.length > 0) {
            results = results.filter(item => {
                // Para IDs não numéricos (ex: UUID em data.id ou doc.id), testar também data.id e _docId
                if (nonNumericIdFilter) {
                    const targetId = String(nonNumericIdFilter.value).trim();
                    const matchesAnyId = String(item.row.id) === targetId || String(item.data.id || '') === targetId || String(item.row._docId) === targetId;
                    if (!matchesAnyId) return false;
                    const otherFilters = conditions.memoryFilters.filter(f => f !== nonNumericIdFilter);
                    return this._applyInMemoryFilters([item.row], otherFilters).length > 0;
                }
                return this._applyInMemoryFilters([item.row], conditions.memoryFilters).length > 0;
            });
        }

        return results;
    }

    async _getNextId(table) {
        const counterRef = this.db.collection('_counters').doc(table);

        return this.db.runTransaction(async (transaction) => {
            const counterDoc = await transaction.get(counterRef);

            let nextId;
            if (!counterDoc.exists) {
                nextId = 1;
                transaction.set(counterRef, { current: 1 });
            } else {
                nextId = counterDoc.data().current + 1;
                transaction.update(counterRef, { current: nextId });
            }

            return nextId;
        });
    }

    _convertTimestamps(obj) {
        const result = { ...obj };
        for (const [key, value] of Object.entries(result)) {
            if (value && typeof value === 'object' && value.toDate) {
                result[key] = value.toDate().toISOString();
            }
        }
        // Remover campo interno
        delete result._numericId;
        delete result._docId;
        return result;
    }

    async close() {
        // Firestore nÃ£o precisa fechar conexÃ£o
        return Promise.resolve();
    }
}

module.exports = new Database();

