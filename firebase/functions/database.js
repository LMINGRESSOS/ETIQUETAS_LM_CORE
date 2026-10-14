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
                data[col] = params[paramIndex++];
            } else if (vals[i].toUpperCase() === 'CURRENT_TIMESTAMP') {
                data[col] = FieldValue.serverTimestamp();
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

        // Obter prÃ³ximo ID auto-incrementado
        const nextId = await this._getNextId(table);
        data._numericId = nextId;

        const docRef = await this.db.collection(table).add(data);

        return { id: nextId, lastID: nextId, changes: 1, _docId: docRef.id };
    }

    async _handleUpdate(sql, params) {
        const tableMatch = sql.match(/UPDATE\s+(\w+)\s+SET/i);
        if (!tableMatch) throw new Error('Tabela nÃ£o encontrada no UPDATE: ' + sql);
        const table = tableMatch[1];

        // Extrair WHERE clause para encontrar o documento
        const whereMatch = sql.match(/WHERE\s+(.+)$/is);
        if (!whereMatch) throw new Error('WHERE nÃ£o encontrado no UPDATE: ' + sql);

        const setMatch = sql.match(/SET\s+(.+?)\s+WHERE/is);
        if (!setMatch) throw new Error('SET nÃ£o encontrado no UPDATE: ' + sql);

        const setClauses = setMatch[1].split(',').map(c => c.trim());
        const updateData = {};

        // Contar placeholders no SET
        let paramIndex = 0;
        setClauses.forEach(clause => {
            const [col, val] = clause.split('=').map(s => s.trim());
            if (val === '?') {
                updateData[col] = params[paramIndex++];
            } else if (val && val.includes('COALESCE')) {
                // COALESCE(?, coluna) â†’ usar o param se nÃ£o for null
                const paramVal = params[paramIndex++];
                if (paramVal !== null && paramVal !== undefined) {
                    updateData[col] = paramVal;
                }
            } else if (val === 'CURRENT_TIMESTAMP') {
                updateData[col] = FieldValue.serverTimestamp();
            } else if (val && val.includes('+ 1')) {
                updateData[col] = FieldValue.increment(1);
            } else if (val === 'NULL') {
                updateData[col] = null;
            } else if (val && val.match(/^'(.+)'$/)) {
                // Literal string: status = 'aguardando'
                updateData[col] = val.match(/^'(.+)'$/)[1];
            } else if (val && val.match(/^\d+$/)) {
                // Literal numÃ©rico: print_count = 1
                updateData[col] = parseInt(val, 10);
            }
        });

        // Parse WHERE para encontrar documentos
        const whereParams = params.slice(paramIndex);
        const docs = await this._findByWhere(table, whereMatch[1], whereParams);

        if (docs.length === 0) return { changes: 0 };

        const batch = this.db.batch();
        docs.forEach(doc => {
            batch.update(doc.ref, updateData);
        });
        await batch.commit();

        return { changes: docs.length };
    }

    async _handleDelete(sql, params) {
        const tableMatch = sql.match(/DELETE\s+FROM\s+(\w+)/i);
        if (!tableMatch) throw new Error('Tabela nÃ£o encontrada no DELETE: ' + sql);
        const table = tableMatch[1];

        const whereMatch = sql.match(/WHERE\s+(.+)$/i);
        if (!whereMatch) return { changes: 0 };

        const docs = await this._findByWhere(table, whereMatch[1], params);

        if (docs.length === 0) return { changes: 0 };

        const batch = this.db.batch();
        docs.forEach(doc => batch.delete(doc.ref));
        await batch.commit();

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
        if (selectMatch) {
            const rawFields = selectMatch[1].split(',').map(s => s.trim());
            for (const f of rawFields) {
                if (f.includes(' as ') || f.includes(' AS ')) continue;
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

        // Parse WHERE conditions
        const whereMatch = sql.match(/WHERE\s+(.+?)(?:\s+ORDER|\s+LIMIT|\s*$)/is);
        const orderMatch = sql.match(/ORDER\s+BY\s+([\w.]+)\s*(ASC|DESC)?/i);
        const limitMatch = sql.match(/LIMIT\s+(\d+)/i);
        
        let snapshot;
        let usedFallback = false;
        let conditions = { filters: [], memoryFilters: [] };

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
            // (IS NULL, LIKE, OR...), no ORDER BY e no JOIN. Antes, ex: "SELECT id ... WHERE deleted_at IS NULL"
            // não baixava deleted_at, o filtro via undefined e deixava passar etiquetas deletadas.
            // Os campos extras são removidos do resultado no final (formato de saída inalterado).
            if (projectFields.length > 0) {
                const needed = new Set(projectFields);
                needed.add('_numericId');
                const extra = new Set();
                this._collectFilterFields(conditions.memoryFilters, extra);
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
                query = query.select(...needed);
            }

            // SEMPRE enviar LIMIT ao Firestore (antes só enviava sem WHERE — causava full-scans)
            // Nota: se há memoryFilters (LIKE, IS NULL, OR), o limit nativo pode cortar resultados
            // necessários. Nesse caso, usamos um limit maior como safety net.
            if (limitMatch) {
                const requestedLimit = parseInt(limitMatch[1]);
                if (conditions.memoryFilters && conditions.memoryFilters.length > 0) {
                    // Com filtros em memória, buscar mais docs para compensar (3x o limit, máx 1000)
                    query = query.limit(Math.min(requestedLimit * 3, 1000));
                } else {
                    query = query.limit(requestedLimit);
                }
            }

            snapshot = await query.get();
        } catch (err) {
            // Fallback mais inteligente: ainda lê a collection, mas com LIMIT para evitar catástrofe
            console.warn('Query Firestore falhou, usando fallback limitado:', err.message);
            let fallbackQuery = this.db.collection(mainTable);
            if (limitMatch) {
                fallbackQuery = fallbackQuery.limit(Math.min(parseInt(limitMatch[1]) * 3, 1000));
            } else {
                fallbackQuery = fallbackQuery.limit(1000); // Safety cap: nunca ler mais de 1000 docs no fallback
            }
            snapshot = await fallbackQuery.get();
            usedFallback = true;
        }

        let results = snapshot.docs.map(doc => {
            const data = doc.data();
            return {
                ...data,
                id: data._numericId || doc.id,
                _docId: doc.id
            };
        });

        // Filtros em memÃ³ria para condiÃ§Ãµes complexas (LIKE, DATE, etc.)
        if (whereMatch) {
            const conditions = this._parseWhereConditions(whereMatch[1], params);

            // Se usou fallback, aplicar TAMBÃ‰M os filtros nativos (equality) em memÃ³ria
            if (usedFallback && conditions.filters.length > 0) {
                results = results.filter(row => {
                    return conditions.filters.every(cond => {
                        let val = row[cond.field];
                        let target = cond.value;
                        // Filtros de DATE() usam objetos Date; o campo pode ser Timestamp do Firestore
                        // (Timestamp.valueOf() é string e não compara corretamente com Date) ou string ISO.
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

        // Resolver JOINs em memÃ³ria
        if (joins.length > 0) {
            results = await this._resolveJoins(results, joins, mainAlias);
        }

        // ORDER BY em memÃ³ria (para garantir)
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

        // LIMIT em memÃ³ria
        if (limitMatch) {
            results = results.slice(0, parseInt(limitMatch[1]));
        }

        // Remover campos que só foram baixados para filtros/ORDER BY/JOIN (não estavam no SELECT)
        if (extraFields.length > 0 && !usedFallback) {
            results = results.map(row => {
                const r = { ...row };
                for (const f of extraFields) delete r[f];
                return r;
            });
        }

        // Converter timestamps do Firestore para strings ISO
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
                memoryFilters.push(this._parseExpr(trimmed, params, state));
                paramCount = state.idx;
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
            const isNullMatch = trimmed.match(/([\w.]+)\s+IS\s+NULL/i);
            if (isNullMatch) {
                const field = isNullMatch[1].includes('.') ? isNullMatch[1].split('.')[1] : isNullMatch[1];
                memoryFilters.push({ field, op: 'isNull' });
                continue;
            }

            // Campo IS NOT NULL
            const isNotNullMatch = trimmed.match(/([\w.]+)\s+IS\s+NOT\s+NULL/i);
            if (isNotNullMatch) {
                const field = isNotNullMatch[1].includes('.') ? isNotNullMatch[1].split('.')[1] : isNotNullMatch[1];
                memoryFilters.push({ field, op: 'isNotNull' });
                continue;
            }

            // LIKE
            const likeMatch = trimmed.match(/([\w.]+)\s+LIKE\s+\?/i);
            if (likeMatch) {
                const field = likeMatch[1].includes('.') ? likeMatch[1].split('.')[1] : likeMatch[1];
                const val = params[paramCount++];
                memoryFilters.push({ field, op: 'like', value: val });
                continue;
            }

            // DATE() comparison
            const dateMatch = trimmed.match(/DATE\(([\w.]+)\)\s*(>=|<=|=|>|<)\s*(?:DATE\(\?\)|\?)/i);
            if (dateMatch) {
                const field = dateMatch[1].includes('.') ? dateMatch[1].split('.')[1] : dateMatch[1];
                const op = dateMatch[2];
                const val = params[paramCount++];
                
                // Manter filtro em memÃ³ria para garantir fallback e precisÃ£o exata
                memoryFilters.push({ field, op: `date${op}`, value: val });
                
                // OtimizaÃ§Ã£o Firestore NATIVO: Evita buscar a collection inteira (reduz 9.000+ reads diÃ¡rios)
                // Usamos new Date() porque os campos created_at/updated_at são Timestamps nativos no Firestore.
                // Se tentarmos comparar Timestamp com String, o Firestore retorna vazio.
                if (op === '>=') {
                    filters.push({ field, op: '>=', value: new Date(val.includes('T') ? val : val + 'T00:00:00.000Z') });
                } else if (op === '>') {
                    filters.push({ field, op: '>', value: new Date(val.includes('T') ? val : val + 'T23:59:59.999Z') });
                } else if (op === '<=') {
                    filters.push({ field, op: '<=', value: new Date(val.includes('T') ? val : val + 'T23:59:59.999Z') });
                } else if (op === '<') {
                    filters.push({ field, op: '<', value: new Date(val.includes('T') ? val : val + 'T00:00:00.000Z') });
                }
                continue;
            }

            // (Grupos OR entre parênteses são tratados no início do loop via _parseExpr)

            // Function wrapper equality: LOWER(field) = ?
            const funcEqMatch = trimmed.match(/(\w+)\(([\w.]+)\)\s*=\s*\?/i);
            if (funcEqMatch) {
                const func = funcEqMatch[1].toLowerCase();
                let field = funcEqMatch[2].includes('.') ? funcEqMatch[2].split('.')[1] : funcEqMatch[2];
                let val = params[paramCount++];
                memoryFilters.push({ field, op: 'funcEq', func, value: val });
                continue;
            }

            // IN clause: field IN (?, ?, ?)
            const inMatch = trimmed.match(/([\w.]+)\s+IN\s*\(([^)]+)\)/i);
            if (inMatch) {
                const field = inMatch[1].includes('.') ? inMatch[1].split('.')[1] : inMatch[1];
                // Conta quantos pontos de interrogaÃ§Ã£o existem
                const count = (inMatch[2].match(/\?/g) || []).length;
                if (count > 0) {
                    const values = params.slice(paramCount, paramCount + count);
                    paramCount += count;
                    if (count <= 30) {
                        const dbField = field === 'id' ? '_numericId' : field;
                        const mappedValues = field === 'id' ? values.map(v => typeof v === 'number' ? v : parseInt(v, 10)) : values;
                        filters.push({ field: dbField, op: 'in', value: mappedValues });
                        memoryFilters.push({ field, op: 'in', value: mappedValues });
                    } else {
                        memoryFilters.push({ field, op: 'in', value: values });
                    }
                }
                continue;
            }

            // Simple equality: field = ?
            const eqMatch = trimmed.match(/([\w.]+)\s*=\s*\?/);
            if (eqMatch) {
                let field = eqMatch[1].includes('.') ? eqMatch[1].split('.')[1] : eqMatch[1];
                let val = params[paramCount++];

                if (field === 'id') {
                    // 'id' Ã© virtual (mapeado de _numericId) â€” usar _numericId no Firestore
                    const numVal = typeof val === 'number' ? val : parseInt(val);
                    filters.push({ field: '_numericId', op: '==', value: numVal });
                    // TambÃ©m filtrar em memÃ³ria pelo campo 'id' (jÃ¡ mapeado no results)
                    memoryFilters.push({ field: 'id', op: '==', value: numVal });
                } else {
                    filters.push({ field, op: '==', value: val });
                }
                continue;
            }

            // Comparison: field >= ?, field <= ?
            const cmpMatch = trimmed.match(/([\w.]+)\s*(>=|<=|>|<|!=)\s*\?/);
            if (cmpMatch) {
                const field = cmpMatch[1].includes('.') ? cmpMatch[1].split('.')[1] : cmpMatch[1];
                const op = cmpMatch[2];
                const val = params[paramCount++];
                if (field === 'id') {
                    // 'id' é virtual (mapeado de _numericId) — o campo 'id' não existe nos documentos
                    filters.push({ field: '_numericId', op, value: typeof val === 'number' ? val : parseInt(val, 10) });
                } else {
                    filters.push({ field, op, value: val });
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
                    if (typeof v.toDate === 'function') v = v.toDate().toISOString();
                    if (filter.op === '>=') return v >= filter.value;
                    if (filter.op === '<=') return v <= filter.value;
                    if (filter.op === '>') return v > filter.value;
                    return v < filter.value;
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
            const values = params.slice(state.idx, state.idx + count);
            state.idx += count;
            return { field: fld(m[1]), op: 'in', value: values };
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
        if (value.toDate) value = value.toDate(); // Firestore Timestamp
        const d = new Date(value);
        if (isNaN(d.getTime())) return null;
        return d.toISOString().split('T')[0];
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
        let query = this.db.collection(table);
        let paramIndex = 0;
        // Local (antes era this._pendingNullFilters, compartilhado entre requisições concorrentes:
        // durante o await abaixo outra requisição podia aplicar/limpar os filtros desta)
        const pendingNullFilters = [];
        let recognized = 0;

        // Parse simples: "id = ?" ou "campo = ? AND campo2 = 'valor'"
        const conditions = whereStr.split(/\s+AND\s+/gi);

        for (const cond of conditions) {
            // Primeiro tentar match com placeholder ?
            const matchPlaceholder = cond.trim().match(/([\w.]+)\s*=\s*\?/);
            // Depois tentar match com valor literal string 'valor'
            const matchLiteral = cond.trim().match(/([\w.]+)\s*=\s*'([^']+)'/);

            if (matchPlaceholder) {
                const field = matchPlaceholder[1].includes('.') ? matchPlaceholder[1].split('.')[1] : matchPlaceholder[1];
                const val = params[paramIndex++];

                if (field === 'id') {
                    query = query.where('_numericId', '==', typeof val === 'string' ? parseInt(val) : val);
                } else {
                    query = query.where(field, '==', val);
                }
                recognized++;
            } else if (matchLiteral) {
                const field = matchLiteral[1].includes('.') ? matchLiteral[1].split('.')[1] : matchLiteral[1];
                const val = matchLiteral[2];

                if (field === 'id') {
                    query = query.where('_numericId', '==', parseInt(val));
                } else {
                    query = query.where(field, '==', val);
                }
                recognized++;
            } else {
                // IS NULL: filtrar em memÃ³ria apÃ³s busca
                const isNullMatch = cond.trim().match(/([\w.]+)\s+IS\s+NULL/i);
                if (isNullMatch) {
                    // Firestore nÃ£o suporta IS NULL nativamente, marcar para filtrar depois
                    const field = isNullMatch[1].includes('.') ? isNullMatch[1].split('.')[1] : isNullMatch[1];
                    pendingNullFilters.push(field);
                    recognized++;
                }
            }
        }

        // Segurança: nenhum filtro reconhecido => o UPDATE/DELETE atingiria a collection inteira
        if (recognized === 0) {
            throw new Error('WHERE não suportado em UPDATE/DELETE (nenhuma condição reconhecida): ' + whereStr);
        }

        const snapshot = await query.get();
        let results = snapshot.docs.map(doc => ({
            ref: doc.ref,
            data: doc.data(),
            id: doc.data()._numericId || doc.id
        }));

        // Aplicar filtros IS NULL em memÃ³ria
        if (pendingNullFilters.length > 0) {
            results = results.filter(doc => {
                return pendingNullFilters.every(field => {
                    const val = doc.data[field];
                    return val === null || val === undefined;
                });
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

