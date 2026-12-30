// Componente de Desmontagem - Fluxo: Iniciar → Nome do Evento → Scanner QR + Nova Etiqueta
const desmontagem = {
    eventName: '',
    eventId: null,
    editingId: null,
    returnToView: null,
    totalValue: 0,
    scannedLabels: [],
    isScanning: false,
    loadedAssemblies: [],
    fluxoData: null,
    initialized: false,
    expandedDisassemblies: new Set(),
    assemblyTypeFilter: {},
    historyData: [],
    totalPreviousLooseChange: 0,
    looseChangeEntries: [],
    _lcNextId: 1,
    statusFilter: null,
    typeFilter: null,
    labelsCache: null,
    _labelsById: new Map(),
    _labelsByCode: new Map(),
    _prefetchPromise: null,
    _audioCtx: null,
    _ptVoice: undefined,

    _setLabelsCache(data) {
        if (!Array.isArray(data)) return;
        this.labelsCache = data;
        this._labelsById = new Map();
        this._labelsByCode = new Map();
        for (let i = 0; i < data.length; i++) {
            const l = data[i];
            if (!l) continue;
            if (l.id !== undefined && l.id !== null) {
                this._labelsById.set(String(l.id), l);
            }
            if (l.code) {
                this._labelsByCode.set(String(l.code).toLowerCase(), l);
            }
        }
    },

    _upsertLabelCache(label) {
        if (!label) return;
        if (!this.labelsCache) {
            this._setLabelsCache([label]);
            return;
        }
        const idStr = label.id !== undefined && label.id !== null ? String(label.id) : null;
        if (idStr && this._labelsById.has(idStr)) {
            const existing = this._labelsById.get(idStr);
            if (existing && existing.code) {
                this._labelsByCode.delete(String(existing.code).toLowerCase());
            }
            Object.assign(existing, label);
            if (existing.code) {
                this._labelsByCode.set(String(existing.code).toLowerCase(), existing);
            }
        } else {
            this.labelsCache.push(label);
            if (idStr) this._labelsById.set(idStr, label);
            if (label.code) this._labelsByCode.set(String(label.code).toLowerCase(), label);
        }
    },

    _lookupCache(code) {
        if (!this.labelsCache && typeof montagem !== 'undefined' && Array.isArray(montagem.labelsCache)) {
            this._setLabelsCache(montagem.labelsCache);
        }
        if (!this.labelsCache) return null;
        const searchCode = String(code).toLowerCase();
        let found = this._labelsByCode.get(searchCode) || this._labelsById.get(searchCode);
        if (!found) {
            const idMatch = String(code).match(/^(\d+)[uU]/);
            if (idMatch) {
                found = this._labelsById.get(idMatch[1]) || null;
            }
        }
        return found || null;
    },

    _prefetchLabels() {
        if (this._prefetchPromise) return this._prefetchPromise;
        this._prefetchPromise = app.apiRequest('/api/labels?view=montagem')
            .then(res => res.ok ? res.json() : null)
            .then(data => {
                if (data) this._setLabelsCache(data);
                return data;
            })
            .catch(e => console.error('Erro no prefetch de etiquetas para desmontagem:', e))
            .finally(() => {
                this._prefetchPromise = null;
            });
        return this._prefetchPromise;
    },

    init() {
        this._prefetchLabels();
        if (!this.initialized) {
            this.initialized = true;
            return this.applyPresetFilter();
        } else {
            return this.loadHistory();
        }
    },

    // Escapa texto para uso seguro em innerHTML e atributos (inclui aspas)
    _esc(v) {
        if (v === null || v === undefined) return '';
        return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    },

    applyPresetFilter() {
        const preset = document.getElementById('desmontagemFilterPreset').value;
        const startDateEl = document.getElementById('desmontagemFilterStartDate');
        const endDateEl = document.getElementById('desmontagemFilterEndDate');
        
        const today = new Date();
        const year = today.getFullYear();
        const month = String(today.getMonth() + 1).padStart(2, '0');
        
        if (preset === 'todos') {
            startDateEl.value = '';
            endDateEl.value = '';
        } else if (preset === 'hoje') {
            const dateStr = `${year}-${month}-${String(today.getDate()).padStart(2, '0')}`;
            startDateEl.value = dateStr;
            endDateEl.value = dateStr;
        } else if (preset === 'mes') {
            startDateEl.value = `${year}-${month}-01`;
            const lastDay = new Date(year, today.getMonth() + 1, 0).getDate();
            endDateEl.value = `${year}-${month}-${String(lastDay).padStart(2, '0')}`;
        } else if (preset === 'semana_passada') {
            const dayOfWeek = today.getDay();
            const jsDay = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
            const firstDayOfWeek = new Date(today);
            firstDayOfWeek.setDate(today.getDate() - jsDay - 7);
            const lastDayOfWeek = new Date(firstDayOfWeek);
            lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 6);
            
            startDateEl.value = `${firstDayOfWeek.getFullYear()}-${String(firstDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(firstDayOfWeek.getDate()).padStart(2, '0')}`;
            endDateEl.value = `${lastDayOfWeek.getFullYear()}-${String(lastDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(lastDayOfWeek.getDate()).padStart(2, '0')}`;
        } else if (preset === 'semana_atual') {
            // Semana atual (Segunda a Domingo)
            const dayOfWeek = today.getDay();
            const jsDay = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
            const firstDayOfWeek = new Date(today);
            firstDayOfWeek.setDate(today.getDate() - jsDay);
            const lastDayOfWeek = new Date(firstDayOfWeek);
            lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 6);
            
            startDateEl.value = `${firstDayOfWeek.getFullYear()}-${String(firstDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(firstDayOfWeek.getDate()).padStart(2, '0')}`;
            endDateEl.value = `${lastDayOfWeek.getFullYear()}-${String(lastDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(lastDayOfWeek.getDate()).padStart(2, '0')}`;
        } else if (preset === 'semana') {
            // Esta Semana (Quarta a Terça)
            const dayOfWeek = today.getDay();
            const diffToWednesday = (dayOfWeek + 7 - 3) % 7;
            const firstDayOfWeek = new Date(today);
            firstDayOfWeek.setDate(today.getDate() - diffToWednesday);
            const lastDayOfWeek = new Date(firstDayOfWeek);
            lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 6);

            startDateEl.value = `${firstDayOfWeek.getFullYear()}-${String(firstDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(firstDayOfWeek.getDate()).padStart(2, '0')}`;
            endDateEl.value = `${lastDayOfWeek.getFullYear()}-${String(lastDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(lastDayOfWeek.getDate()).padStart(2, '0')}`;
        }
        
        return this.loadHistory();
    },

    async loadHistory() {
        const tbody = document.getElementById('desmontagemHistoryTableBody');
        if (tbody) tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; padding: 2rem;"><div style="display: inline-block; width: 24px; height: 24px; border: 3px solid var(--border-color); border-top-color: var(--primary); border-radius: 50%; animation: spin 0.8s linear infinite;"></div><br><span style="color: var(--text-muted); font-size: 0.9rem;">Carregando desmontagens...</span></td></tr>';
        try {
            // Auto-close partials: fire-and-forget (não bloqueia o carregamento)
            app.apiRequest('/api/disassemblies/auto-close-partials', { method: 'POST' }).then(async res => {
                if (res.ok) {
                    try {
                        const data = await res.json();
                        if (data.closedCount > 0) {
                            utils.showToast(`${data.closedCount} desmontagem(ns) parcial(is) antiga(s) concluída(s) automaticamente.`, 'info');
                        }
                    } catch(e) {}
                }
            }).catch(e => console.warn('auto-close-partials falhou:', e));

            let url = '/api/disassemblies?';
            const params = new URLSearchParams();
            
            const dateTypeEl = document.getElementById('desmontagemFilterDateType');
            const dateType = dateTypeEl ? dateTypeEl.value : 'desmontagem';
            
            // Fetch ALL disassemblies and ALL assemblies (without labels) to apply exact date filtering in-memory
            params.append('date_type', dateType);

            const assemParams = new URLSearchParams();
            assemParams.append('exclude_labels', 'true');
            assemParams.append('_t', Date.now());

            const [response, assemRes] = await Promise.all([
                app.apiRequest(url + params.toString()),
                app.apiRequest('/api/assemblies?' + assemParams.toString())
            ]);

            let disassemblies = [];
            if (response.ok) disassemblies = await response.json();
            let assemblies = [];
            if (assemRes.ok) assemblies = await assemRes.json();

            // Identificar montagens que ainda não tem NENHUMA desmontagem
            const disEvents = new Set(disassemblies.map(d => d.event_name ? d.event_name.toLowerCase().trim() : ''));
            const disEventIds = new Set(disassemblies.map(d => d.event_id).filter(Boolean));
            
            const validAssemblies = assemblies.filter(a => {
                if (a.total_value <= 0 || !a.event_name) return false;
                if (a.is_disassembled) return false;
                // Não exibir previsões não montadas ('aguardando') nem montagens parciais/canceladas como 'Aguardando Desmontagem'
                if (a.status === 'aguardando' || a.status === 'parcial' || a.status === 'cancelado') return false;
                if (a.event_id) {
                    // Se a montagem tem UUID, verificar APENAS por UUID
                    if (disEventIds.has(a.event_id)) return false;
                } else {
                    // Fallback por nome: APENAS para montagens legadas sem event_id
                    if (disEvents.has(a.event_name.toLowerCase().trim())) return false;
                }
                return true;
            });

            const pendingRows = validAssemblies.map(a => ({
                id: 'pendente_' + a.id,
                is_pending: true,
                event_name: a.event_name,
                event_id: a.event_id,
                created_at: a.created_at,
                created_by_username: a.created_by_username,
                client_name: a.client_name,
                manager_names: a.manager_names,
                event_parameters: a.event_parameters,
                total_value_to_disassemble: a.total_value
            }));

            // Enriquecer cada desmontagem com dados da montagem correspondente
            disassemblies.forEach(d => {
                let fullMatch = null;
                if (d.event_id) {
                    fullMatch = assemblies.find(va => va.event_id && va.event_id === d.event_id);
                }
                if (!fullMatch) {
                    const key = d.event_name ? d.event_name.toLowerCase().trim() : '';
                    // Quando há múltiplas montagens com o mesmo nome, preferir a mais recente
                    const candidates = assemblies.filter(va => va.event_name && va.event_name.toLowerCase().trim() === key);
                    if (candidates.length > 1) {
                        candidates.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
                    }
                    fullMatch = candidates[0] || null;
                }
                if (fullMatch) {
                    d._fullMatchId = fullMatch.id;
                    d.client_name = fullMatch.client_name || null;
                    d.manager_names = fullMatch.manager_names || d.manager_names || null;
                    // Herdar event_parameters da montagem (contém event_date) se a desmontagem não tiver
                    if (!d.event_parameters && fullMatch.event_parameters) {
                        d.event_parameters = fullMatch.event_parameters;
                    }
                    // Guardar o valor montado original para exibição correta
                    d.total_value_montado = parseFloat(fullMatch.total_value) || 0;
                    d._assemblyLooseChange = parseFloat(fullMatch.loose_change) || 0;
                    // Guardar box_data para recalcular valor montado sem depender de total_value (que pode estar dobrado)
                    try {
                        d._assemblyBoxData = fullMatch.box_data ? (typeof fullMatch.box_data === 'string' ? JSON.parse(fullMatch.box_data) : fullMatch.box_data) : [];
                    } catch(e) { d._assemblyBoxData = []; }
                    // Guardar a data de criação da montagem como fallback para data do evento
                    d.assembly_created_at = fullMatch.created_at;
                    // Guardar IDs das etiquetas da montagem original para classificar "Novas Etiquetas" no detalhamento
                    try {
                        const assemblyLabels = fullMatch.scanned_labels ? JSON.parse(typeof fullMatch.scanned_labels === 'string' ? fullMatch.scanned_labels : JSON.stringify(fullMatch.scanned_labels)) : [];
                        d._assemblyLabelIds = new Set(assemblyLabels.map(l => String(typeof l === 'object' && l !== null ? l.id : l)));
                    } catch(e) { d._assemblyLabelIds = new Set(); }
                } else {
                    d.client_name = null;
                }
            });

            const finalHistory = [...pendingRows, ...disassemblies];
            finalHistory.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
            
            // Busca pontual das etiquetas das montagens renderizadas para no sobrecarregar o trfego (Novas/Consumidas)
            const assemblyIdsToFetch = new Set();
            finalHistory.forEach(row => {
                // Usar a montagem casada no enriquecimento (validAssemblies exclui as montagens já desmontadas)
                // e buscar apenas para linhas expandidas; demais são buscadas sob demanda em toggleDisassemblyExpand
                if (!row.is_pending && row._fullMatchId != null && this.expandedDisassemblies.has(String(row.id))) {
                    assemblyIdsToFetch.add(row._fullMatchId);
                    row._matched_assembly_id = row._fullMatchId;
                    row._assemblyLabelsFetched = true;
                }
            });

            if (assemblyIdsToFetch.size > 0) {
                try {
                    const lRes = await app.apiRequest('/api/assemblies/labels_by_ids', {
                        method: 'POST',
                        headers: {'Content-Type': 'application/json'},
                        body: JSON.stringify({ ids: Array.from(assemblyIdsToFetch) })
                    });
                    if (lRes.ok) {
                        const labelsMap = await lRes.json();
                        finalHistory.forEach(row => {
                            if (!row.is_pending && row._matched_assembly_id && labelsMap[row._matched_assembly_id]) {
                                try {
                                    const parsed = JSON.parse(typeof labelsMap[row._matched_assembly_id] === 'string' ? labelsMap[row._matched_assembly_id] : JSON.stringify(labelsMap[row._matched_assembly_id]));
                                    row._assemblyLabelIds = new Set(parsed.map(l => String(typeof l === 'object' && l !== null ? l.id : l)));
                                } catch(e) {}
                            }
                        });
                    }
                } catch (e) {
                    console.error('Erro ao buscar etiquetas da montagem:', e);
                }
            }
            
            this.renderHistory(finalHistory);
            this._populateEventFilter();
        } catch (error) {
            console.error('Erro na requisição de histórico:', error);
            if (tbody) tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; padding: 2rem; color: var(--error-color);">Erro ao carregar histórico. Tente novamente.</td></tr>';
            this.renderHistory([]);
        }
    },

    _populateEventFilter() {
        const select = document.getElementById('desmontagemFilterEvent');
        if (!select) return;
        const previousValue = select.value;
        
        const uniqueEvents = new Map();
        (this.historyData || []).forEach(d => {
            if (!d.event_name) return;
            const key = d.event_id || d.event_name;
            if (!uniqueEvents.has(key)) {
                uniqueEvents.set(key, { key: key, name: d.event_name });
            }
        });
        const events = Array.from(uniqueEvents.values()).sort((a, b) => a.name.localeCompare(b.name));
        
        const listId = select.getAttribute('list');
        if (listId) {
            const datalist = document.getElementById(listId);
            if (datalist) datalist.innerHTML = events.map(e => `<option value="${this._esc(e.name)}">`).join('');
        } else {
            select.innerHTML = '<option value="">Todos os Eventos</option>' + events.map(e => `<option value="${this._esc(e.key)}">${this._esc(e.name)}</option>`).join('');
            if (previousValue && events.some(e => e.key === previousValue || e.name === previousValue)) {
                select.value = previousValue;
            }
        }
    },

    setTypeFilter(type) {
        if (this.typeFilter === type) {
            this.typeFilter = null;
        } else {
            this.typeFilter = type;
        }
        this.updateTable();
    },

    setFilter(status) {
        if (this.statusFilter === status) {
            this.statusFilter = null; // desativar filtro se clicar no mesmo
        } else {
            this.statusFilter = status;
        }
        
        // Atualizar opacidade das pills
        const pills = ['Desmontados', 'Aguardando', 'Parcial'];
        pills.forEach(p => {
            const el = document.getElementById(`desmontagemFilterPill${p}`);
            if (el) {
                if (this.statusFilter) {
                    el.style.opacity = (this.statusFilter === p.toLowerCase()) ? '1' : '0.4';
                    el.style.boxShadow = (this.statusFilter === p.toLowerCase()) ? '0 0 0 2px var(--text-primary)' : 'none';
                } else {
                    el.style.opacity = '1';
                    el.style.boxShadow = 'none';
                }
            }
        });
        
        this.renderHistory();
    },

    renderHistory(history) {
        if (history) this.historyData = history;
        const tbody = document.getElementById('desmontagemHistoryTableBody');
        if (!tbody) return;

        // Filtrar por evento selecionado
        const eventSelect = document.getElementById('desmontagemFilterEvent');
        const selectedEvent = eventSelect ? eventSelect.value.trim() : '';
        let baseData = selectedEvent
            ? this.historyData.filter(d => {
                const key = d.event_id || d.event_name;
                return key === selectedEvent || (d.event_name && d.event_name.toLowerCase().includes(selectedEvent.toLowerCase()));
            })
            : this.historyData;

        // Apply Date Filter in-memory (using Event Date)
        const startDateEl = document.getElementById('desmontagemFilterStartDate');
        const endDateEl = document.getElementById('desmontagemFilterEndDate');
        const startDateStr = startDateEl && startDateEl.value ? startDateEl.value : null;
        const endDateStr = endDateEl && endDateEl.value ? endDateEl.value : null;
        
        let startObj = startDateStr ? new Date(startDateStr + 'T00:00:00') : null;
        let endObj = endDateStr ? new Date(endDateStr + 'T23:59:59') : null;

        const getEventDateObj = (assembly) => {
            let dateObj;
            try {
                if (assembly.event_parameters) {
                    const p = typeof assembly.event_parameters === 'string' ? JSON.parse(assembly.event_parameters) : assembly.event_parameters;
                    if (p.event_date) {
                        const parts = p.event_date.split('-');
                        if (parts.length === 3) {
                            dateObj = new Date(parseInt(parts[0]), parseInt(parts[1])-1, parseInt(parts[2]));
                        }
                    }
                }
            } catch(e) {}
            if (!dateObj) dateObj = new Date(assembly.assembly_created_at || assembly.created_at || 0);
            return dateObj;
        };

        baseData = baseData.filter(d => {
            const isFinalized = !d.is_pending && (
                d.is_total == 1 ||
                d.is_total === true ||
                (d.justification && String(d.justification).trim() !== '')
            );
            // Trocos aguardando desmontagem ou parciais ignoram o filtro da semana/período até serem finalizados
            if (!isFinalized) return true;

            const dateObj = getEventDateObj(d);
            if (isNaN(dateObj.getTime())) return true;
            if (startObj && dateObj < startObj) return false;
            if (endObj && dateObj > endObj) return false;
            return true;
        });

        let desmontadosCount = 0;
        let aguardandoCount = 0;
        let parcialCount = 0;

        // Calcular contadores totais antes de aplicar o filtro de status
        baseData.forEach(d => {
            if (d.is_pending) {
                aguardandoCount++;
            } else {
                const isTotal = d.is_total == 1 || (d.justification && d.justification.trim() !== '');
                if (isTotal) desmontadosCount++;
                else parcialCount++;
            }
        });

        // Aplicar filtro de status (pill clicada)
        let displayData = baseData;
        if (this.statusFilter) {
            displayData = baseData.filter(d => {
                if (this.statusFilter === 'aguardando') return d.is_pending;
                const isTotal = d.is_total == 1 || (d.justification && d.justification.trim() !== '');
                if (this.statusFilter === 'desmontados') return !d.is_pending && isTotal;
                if (this.statusFilter === 'parcial') return !d.is_pending && !isTotal;
                return true;
            });
        }

        if (displayData.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Nenhuma desmontagem encontrada.</td></tr>';
            
            // Atualizar contadores na tela mesmo se vazio
            const elDesmontados = document.getElementById('desmontagemDesmontadosCount');
            if (elDesmontados) elDesmontados.textContent = desmontadosCount;
            const elAguardando = document.getElementById('desmontagemAguardandoCount');
            if (elAguardando) elAguardando.textContent = aguardandoCount;
            const elParcial = document.getElementById('desmontagemParcialCount');
            if (elParcial) elParcial.textContent = parcialCount;
            
            return;
        }

        const allLabels = dashboard.data || [];
        let html = '';

        const getEventDate = (assembly) => {
            try {
                if (assembly.event_parameters) {
                    const p = typeof assembly.event_parameters === 'string' ? JSON.parse(assembly.event_parameters) : assembly.event_parameters;
                    if (p.event_date) {
                        const parts = p.event_date.split('-');
                        if (parts.length === 3) {
                            return new Date(parseInt(parts[0]), parseInt(parts[1])-1, parseInt(parts[2]));
                        }
                    }
                }
            } catch(e) {}
            return new Date(assembly.assembly_created_at || assembly.created_at || 0);
        };
        const formatEventDate = (assembly) => {
            let dateObj;
            try {
                if (assembly.event_parameters) {
                    const p = typeof assembly.event_parameters === 'string' ? JSON.parse(assembly.event_parameters) : assembly.event_parameters;
                    if (p.event_date) {
                        const parts = p.event_date.split('-');
                        if (parts.length === 3) {
                            dateObj = new Date(parseInt(parts[0]), parseInt(parts[1])-1, parseInt(parts[2]));
                        }
                    }
                }
            } catch(e) {}
            
            if (!dateObj) dateObj = new Date(assembly.assembly_created_at || assembly.created_at);
            if (isNaN(dateObj.getTime())) return '-';
            
            const day = String(dateObj.getDate()).padStart(2, '0');
            const month = String(dateObj.getMonth() + 1).padStart(2, '0');
            const yr = dateObj.getFullYear();
            const curYr = new Date().getFullYear();
            const dateLabel = yr !== curYr ? `${day}/${month}/${yr}` : `${day}/${month}`;
            const days = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
            const dayName = days[dateObj.getDay()];
            
            return `<span style="font-size:0.85em; color:var(--text-secondary); font-weight:600;">${dateLabel}</span><br><span style="font-weight:700; font-size:1.1em; color:var(--primary); text-transform:capitalize;">${dayName}</span>`;
        };

        // Ordenar por Status: 1. Aguardando, 2. Parcial, 3. Desmontado
        displayData.sort((a, b) => {
            const getStatusRank = (item) => {
                if (item.is_pending) return 1;
                const isTotal = item.is_total == 1 || (item.justification && item.justification.trim() !== '');
                if (!isTotal) return 2;
                return 3;
            };
            
            const rankA = getStatusRank(a);
            const rankB = getStatusRank(b);
            
            if (rankA !== rankB) return rankA - rankB;
            
            // Se tiverem o mesmo status, ordena por data de evento CRESCENTE
            return getEventDate(a) - getEventDate(b);
        });

        displayData.forEach(d => {
            let labelIds = [];
            try { 
                const parsed = d.scanned_labels ? JSON.parse(d.scanned_labels) : [];
                labelIds = Array.isArray(parsed) ? parsed : [];
            } catch(e) {}
            const labelCount = labelIds.length;
            const isExpanded = this.expandedDisassemblies.has(String(d.id));
            const statusBadge = '<span style="color: var(--warning-color); font-weight: 600;">⏳ Aguardando Desmontagem</span>';

            if (d.is_pending) {
                html += `
                    <tr style="cursor: pointer; background-color: rgba(241, 196, 15, 0.15); border-left: 4px solid var(--warning-color); opacity: 0.9;" onclick="desmontagem.startSpecific('${this._esc(d.event_name.replace(/\\/g, '\\\\').replace(/'/g, "\\'"))}', '${this._esc(d.event_id || '')}')">
                        <td style="text-align: center;">${formatEventDate(d)}</td>
                        <td style="text-align: center;"><strong>${this._esc(d.event_name)}</strong><br><small class="text-muted" style="color: var(--primary);">${this._esc(d.client_name || 'Sem Parceiro')} ${d.manager_names ? ' | Gerente: ' + app.escapeHtml(d.manager_names) : ''}</small></td>
                        <td style="text-align: center; color: var(--text-muted);">${labelCount}</td>
                        <td style="text-align: center;">${this._esc(d.created_by_username || '-')}</td>
                        <td style="text-align: center; color: var(--primary); font-weight: bold;">${dashboard.formatCurrency(d.total_value_to_disassemble)}</td>
                        <td style="text-align: center;">${statusBadge}</td>
                        <td style="text-align: center;">
                            <button class="btn btn-secondary" style="padding: 0.3rem 0.6rem; font-size: 0.85rem; display: inline-flex; align-items: center; gap: 0.3rem;" onclick="event.stopPropagation(); desmontagem.startSpecific('${this._esc(d.event_name.replace(/\\/g, '\\\\').replace(/'/g, "\\'"))}', '${this._esc(d.event_id || '')}')" title="Continuar">
                                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><polyline points="1 4 1 10 7 10"></polyline><polyline points="23 20 23 14 17 14"></polyline><path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15"></path></svg> Continuar
                            </button>
                        </td>
                    </tr>
                `;
                return; // skip the rest of the loop for this item
            }

            // Usa a flag is_total. Como fallback para antigas, checamos a justificativa (pois só o Concluir pedia justificativa)
            const isTotal = d.is_total == 1 || (d.justification && d.justification.trim() !== '');
            const isMissing = d.justification && d.justification.trim() !== '';
            const hasRecordedBreakage = d.breakage_value != null && d.breakage_value > 0;

            const borderColor = isTotal ? 'var(--success-color)' : 'var(--warning-color)';
            const gradientColor = isMissing ? 'rgba(231, 76, 60, 0.15)' : 'rgba(46, 204, 113, 0.12)';
            
            let missingWarning = '';
            if (hasRecordedBreakage) {
                const isTeamPaymentHist = Boolean(d.is_team_payment == 1 || d.is_team_payment === true || (d.justification && String(d.justification).includes('Pagamento Equipe')));
                const isNegClosingHist = Boolean(d.is_negative_closing == 1 || d.is_negative_closing === true || (d.justification && String(d.justification).includes('Fechamento Negativo')));
                const specialTags = [];
                if (isTeamPaymentHist) specialTags.push('<span style="color: var(--primary-light); font-weight: 600;">👷 Pagamento Equipe</span>');
                if (isNegClosingHist) specialTags.push('<span style="color: #f59e0b; font-weight: 600;">📉 Fechamento Negativo</span>');
                const toleranceLabel = specialTags.length > 0
                    ? specialTags.join(' &nbsp;•&nbsp; ')
                    : (d.within_tolerance 
                        ? '<span style="color: var(--success-color); font-weight: 600;">✔ Dentro da tolerância</span>'
                        : '<span style="color: var(--error-color); font-weight: 600;">⚠ Acima da tolerância</span>');
                missingWarning = `<div style="margin-top: 0.5rem; font-size: 0.8rem;">
                    <span style="color: var(--error-color);">Quebra: R$ ${parseFloat(d.breakage_value).toFixed(2)}</span>
                    &nbsp;|&nbsp; ${toleranceLabel}
                </div>`;
                if (d.justification && d.justification.trim()) {
                    missingWarning += `<div style="margin-top: 0.25rem; color: var(--text-muted); font-size: 0.75rem; font-style: italic;">📝 ${this._esc(d.justification)}</div>`;
                }
            } else if (isMissing) {
                missingWarning = `<div style="margin-top: 0.5rem; color: var(--error-color); font-size: 0.8rem;">⚠ Justificativa de Quebra/Falta: ${this._esc(d.justification)}</div>`;
            }

            let statusLabel;
            if (isTotal) {
                const justStr = d.justification ? String(d.justification) : '';
                if (justStr.includes('[Sobra:')) {
                    statusLabel = '<span style="color: var(--success-color); font-weight: 600;">📈 Desmontado com Sobra</span>';
                } else if (justStr.includes('Pagamento Equipe') && justStr.includes('Fechamento Negativo')) {
                    statusLabel = '<span style="color: var(--primary-light); font-weight: 600;">👷📉 Desmontado (Pag. Equipe + Fech. Negativo)</span>';
                } else if (justStr.includes('Pagamento Equipe')) {
                    statusLabel = '<span style="color: var(--primary-light); font-weight: 600;">👷 Desmontado (Pag. Equipe)</span>';
                } else if (justStr.includes('Fechamento Negativo')) {
                    statusLabel = '<span style="color: #f59e0b; font-weight: 600;">📉 Desmontado (Fech. Negativo)</span>';
                } else if (justStr.includes('[Falta:') || hasRecordedBreakage) {
                    if (d.within_tolerance) {
                        statusLabel = '<span style="color: var(--success-color); font-weight: 600;">✔ Desmontado com Quebra Tolerada</span>';
                    } else {
                        statusLabel = '<span style="color: var(--error-color); font-weight: 600;">⚠ Desmontado com Quebra</span>';
                    }
                } else if (justStr.includes('14 dias') || justStr.includes('Automático:')) {
                    statusLabel = '<span style="color: var(--primary); font-weight: 600;">🤖 Desmontado Auto</span>';
                } else {
                    statusLabel = '<span style="color: var(--success-color); font-weight: 600;">✔ Desmontado</span>';
                }
            } else {
                statusLabel = '<span style="color: var(--warning-color); font-weight: 600;">⏳ Parcial</span>';
            }

            html += `
                <tr style="cursor: pointer; background: linear-gradient(90deg, ${gradientColor} 0%, transparent 100%); border-left: 4px solid ${borderColor};" onclick="desmontagem.toggleDisassemblyExpand(event, '${d.id}')">
                    <td style="text-align: center;">${formatEventDate(d)}</td>
                    <td style="text-align: center;">
                        <strong>${this._esc(d.event_name)}</strong><br>
                        <small class="text-muted" style="color: var(--primary);">${this._esc(d.client_name || 'Sem Parceiro')} ${d.manager_names ? ' | Gerente: ' + app.escapeHtml(d.manager_names) : ''}</small>
                        ${missingWarning}
                    </td>
                    <td style="text-align: center;">${labelCount}</td>
                    <td style="text-align: center;">${this._esc(d.created_by_username || '-')}</td>
                    <td style="text-align: center; color: ${borderColor}; font-weight: bold;">${dashboard.formatCurrency(parseFloat(d.total_value) || 0)}</td>
                    <td style="text-align: center;">${statusLabel}</td>
                    <td style="text-align: center; white-space: nowrap;">
                        <button class="btn btn-info" style="padding: 0.3rem; margin-right: 0.25rem;" onclick="event.stopPropagation(); desmontagem.toggleDisassemblyExpand(null, '${d.id}')" title="Detalhamento"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle; transition: transform 0.2s; ${isExpanded ? 'transform: rotate(180deg);' : ''}"><polyline points="6 9 12 15 18 9"></polyline></svg></button>

                        <button class="btn btn-secondary" style="padding: 0.3rem; margin-right: 0.25rem;" onclick="event.stopPropagation(); desmontagem.editDisassembly('${d.id}')" title="Editar Desmontagem"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg></button>
                        <button class="btn btn-error" style="padding: 0.3rem;" onclick="event.stopPropagation(); desmontagem.deleteDisassembly('${d.id}')" title="Excluir Desmontagem"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg></button>
                    </td>
                </tr>
            `;

            if (isExpanded) {
              try {
                console.log('[DESM-RENDER] Rendering expanded for id:', d.id);
                const labelDataArray = d.scanned_labels_data || [];
                const allItems = this._buildLabelList(labelIds, labelDataArray, allLabels);

                // --- 📊 Detalhamento de Desmontagem ---
                // Respeitar total_value_montado (Soberania do Valor Manual) e não duplicar loose_change (já incluído em b.subtotal)
                let totalMontadoHistorico = parseFloat(d.total_value_montado) || 0;
                if (!(totalMontadoHistorico > 0) && d._assemblyBoxData && d._assemblyBoxData.length > 0) {
                    d._assemblyBoxData.forEach(b => { totalMontadoHistorico += parseFloat(b.subtotal) || 0; });
                }
                if (totalMontadoHistorico === 0) {
                    totalMontadoHistorico = parseFloat(d.total_value) || 0;
                }
                const divisor = totalMontadoHistorico > 0 ? totalMontadoHistorico : 1;

                let sumLidas = 0, sumNovas = 0, sumConsumidas = 0;
                const sumAvulso = parseFloat(d.loose_change) || 0;
                const assemblyLabelIds = d._assemblyLabelIds || new Set();
                allItems.forEach(item => {
                    const val = (typeof dashboard.getLabelValue === 'function') ? dashboard.getLabelValue(item.noteType) : 0;
                    // "Novas Etiquetas": etiquetas que NÃO estavam na montagem original
                    if (assemblyLabelIds.size > 0 && !assemblyLabelIds.has(String(item.actualId))) {
                        sumNovas += val;
                    } else {
                        sumLidas += val;
                    }
                });

                const isTotal = d.is_total == 1 || (d.justification && d.justification.trim() !== '');

                const totalRetornado = sumLidas + sumAvulso + sumNovas;
                if (isTotal && totalMontadoHistorico > 0) {
                    sumConsumidas = Math.max(0, totalMontadoHistorico - totalRetornado);
                }
                const pctLidas = ((sumLidas / divisor) * 100).toFixed(1);
                const pctAvulso = ((sumAvulso / divisor) * 100).toFixed(1);
                const pctNovas = ((sumNovas / divisor) * 100).toFixed(1);
                const pctConsumidas = ((sumConsumidas / divisor) * 100).toFixed(1);
                const pctTotal = ((totalRetornado / divisor) * 100).toFixed(1);
                const fc = (v) => { try { return dashboard.formatCurrency(v || 0); } catch(e) { return 'R$ 0,00'; } };

                html += `
                    <tr class="row-sub-item" style="background-color: var(--bg-surface);">
                        <td colspan="7" style="padding: 0.5rem 1rem;">
                            <div style="background: var(--bg-card); border-radius: 6px; padding: 0.5rem 1rem; border: 1px solid var(--border-color); margin-bottom: 0.8rem;">
                                <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.3rem;">
                                    <strong>📊 Detalhamento de Desmontagem</strong>
                                    <span style="font-size: 0.85rem;">Enviado: <strong>${fc(totalMontadoHistorico)}</strong></span>
                                </div>
                                <div style="display: flex; gap: 0.6rem; flex-wrap: wrap; font-size: 0.85rem;">
                                    <div style="flex:1; min-width:90px; background:var(--bg-secondary); padding:0.4rem; border-radius:4px; text-align:center;">
                                        <span style="color:var(--text-muted); display:block; margin-bottom:2px;">Etiquetas Lidas</span>
                                        <strong>${fc(sumLidas)}</strong><br><span style="color:var(--primary); font-weight:bold;">${pctLidas}%</span>
                                    </div>
                                    <div style="flex:1; min-width:90px; background:var(--bg-secondary); padding:0.4rem; border-radius:4px; text-align:center;">
                                        <span style="color:var(--text-muted); display:block; margin-bottom:2px;">Troco Avulso</span>
                                        <strong>${fc(sumAvulso)}</strong><br><span style="color:var(--warning-color); font-weight:bold;">${pctAvulso}%</span>
                                    </div>
                                    <div style="flex:1; min-width:90px; background:var(--bg-secondary); padding:0.4rem; border-radius:4px; text-align:center;">
                                        <span style="color:var(--text-muted); display:block; margin-bottom:2px;">Novas Etiquetas</span>
                                        <strong>${fc(sumNovas)}</strong><br><span style="color:var(--info-color, var(--primary)); font-weight:bold;">${pctNovas}%</span>
                                    </div>
                                    <div style="flex:1; min-width:90px; background:var(--bg-secondary); padding:0.4rem; border-radius:4px; text-align:center;">
                                        <span style="color:var(--text-muted); display:block; margin-bottom:2px;">Consumidas</span>
                                        <strong>${fc(sumConsumidas)}</strong><br><span style="color:var(--error-color); font-weight:bold;">${pctConsumidas}%</span>
                                    </div>
                                    <div style="flex:1; min-width:90px; background:var(--bg-tertiary); padding:0.4rem; border-radius:4px; text-align:center; border:1px solid var(--border-color);">
                                        <span style="color:var(--text-color); display:block; margin-bottom:2px;">Total Retornado</span>
                                        <strong>${fc(totalRetornado)}</strong><br><span style="color:${totalRetornado >= totalMontadoHistorico ? 'var(--success-color)' : 'var(--error-color)'}; font-weight:bold;">${pctTotal}%</span>
                                    </div>
                                </div>
                            </div>
                        </td>
                    </tr>
                `;

                const activeTypeFilter = this.assemblyTypeFilter[d.id] || null;
                const typeSummaryHtml = this._renderTypeSummary(allItems, d.id, activeTypeFilter);
                if (typeSummaryHtml) {
                    html += `
                        <tr class="row-sub-item" style="background-color: var(--bg-surface);">
                            <td colspan="7" style="padding: 0.5rem 1rem;">
                                <div style="margin-bottom:0.3rem;"><strong style="font-size:0.85rem; color:var(--text-muted);">Quantidade por Tipo:</strong></div>
                                ${typeSummaryHtml}
                            </td>
                        </tr>
                    `;
                }

                if (labelCount > 0) {
                    const visibleItems = activeTypeFilter
                        ? allItems.filter(it => String(it.noteType || '').toLowerCase() === String(activeTypeFilter).toLowerCase())
                        : allItems;
                    visibleItems.forEach(item => {
                        let statusColor = 'var(--text-muted)';
                        let statusText = item.status;
                        if (item.status === 'consumida') { statusColor = 'var(--error-color)'; statusText = 'Consumida'; }
                        else if (item.status === 'em reutilizacao') { statusColor = 'var(--warning-color)'; statusText = 'Em Reutilização'; }
                        else if (item.status === 'montada') { statusColor = 'var(--primary)'; statusText = 'Montada'; }
                        
                        html += `
                            <tr class="row-sub-item" style="background-color: var(--bg-secondary);">
                                <td colspan="2"><span style="display:inline-block; width: 1.5rem; text-align: right; margin-right: 0.5rem; color: var(--text-muted);">&#8627;</span><strong>#${item.actualId}</strong> <small class="text-muted">(${item.code === '-' ? '-' : item.code}) <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="cursor: pointer; margin-left: 4px; color: var(--primary); vertical-align: middle;" onclick="app.copyToClipboard('${item.code}')" title="Copiar código"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></small></td>
                                <td><strong>${item.noteType}</strong></td>
                                <td></td> <!-- Coluna Troco Avulso fica vazia -->
                                <td style="color: var(--text-muted);">${dashboard.formatCurrency(item.valor)}</td>
                                <td style="text-align: center;"><span style="color: ${statusColor}; font-weight: bold; font-size: 0.85rem;">${statusText}</span></td>
                                <td></td> <!-- Ações -->
                            </tr>
                        `;
                    });
                }
              } catch(renderErr) {
                console.error('[DESM-RENDER] ERRO ao renderizar expandido para id:', d.id, renderErr);
              }
            }
        });
        tbody.innerHTML = html;

        const elDesmontados = document.getElementById('desmontagemDesmontadosCount');
        if (elDesmontados) elDesmontados.textContent = desmontadosCount;
        const elAguardando = document.getElementById('desmontagemAguardandoCount');
        if (elAguardando) elAguardando.textContent = aguardandoCount;
        const elParcial = document.getElementById('desmontagemParcialCount');
        if (elParcial) elParcial.textContent = parcialCount;
    },

    toggleDisassemblyExpand(event, id) {
        console.log('[DESM-TOGGLE] called with event=', event, 'id=', id);
        id = String(id);
        
        // Se event vier da row (<tr>), ignorar cliques em botões internos (editar, excluir, etc.)
        // Mas NÃO ignorar quando event é null (vem do botão de detalhes)
        if (event && event.target) {
            const clickedBtn = event.target.closest ? event.target.closest('button') : null;
            if (clickedBtn) {
                console.log('[DESM-TOGGLE] Ignorando clique em botão interno');
                return;
            }
        }

        console.log('[DESM-TOGGLE] expandedDisassemblies antes:', [...this.expandedDisassemblies]);
        
        if (this.expandedDisassemblies.has(id)) {
            this.expandedDisassemblies.delete(id);
            console.log('[DESM-TOGGLE] Collapsed id:', id);
        } else {
            this.expandedDisassemblies.add(id);
            console.log('[DESM-TOGGLE] Expanded id:', id);
        }
        
        console.log('[DESM-TOGGLE] expandedDisassemblies depois:', [...this.expandedDisassemblies]);
        this.renderHistory();

        // Se as etiquetas não estiverem cacheadas no dashboard, busca
        if (this.expandedDisassemblies.has(id) && (!dashboard.data || dashboard.data.length === 0)) {
            app.apiRequest('/api/labels').then(res => res.json()).then(data => {
                dashboard.data = Array.isArray(data) ? data : [];
                if (this.expandedDisassemblies.has(id)) this.renderHistory();
            }).catch(e => {
                console.error("[DESM-TOGGLE] Erro ao carregar etiquetas:", e);
            });
        }

        // Buscar sob demanda as etiquetas da montagem correspondente (classificação "Novas Etiquetas")
        const row = (this.historyData || []).find(r => String(r.id) === id);
        if (this.expandedDisassemblies.has(id) && row && !row.is_pending && row._fullMatchId != null && !row._assemblyLabelsFetched) {
            row._assemblyLabelsFetched = true;
            const assemblyId = row._fullMatchId;
            app.apiRequest('/api/assemblies/labels_by_ids', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ ids: [assemblyId] })
            }).then(res => res.ok ? res.json() : null).then(labelsMap => {
                if (!labelsMap || !labelsMap[assemblyId]) return;
                const raw = labelsMap[assemblyId];
                const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
                if (!Array.isArray(parsed)) return;
                row._matched_assembly_id = assemblyId;
                row._assemblyLabelIds = new Set(parsed.map(l => String(typeof l === 'object' && l !== null ? l.id : l)));
                if (this.expandedDisassemblies.has(id)) this.renderHistory();
            }).catch(e => {
                row._assemblyLabelsFetched = false;
                console.error('[DESM-TOGGLE] Erro ao buscar etiquetas da montagem:', e);
            });
        }
    },

    _buildLabelList(labelIds, labelDataArray, allLabels) {
        const items = [];
        if (!Array.isArray(labelIds)) labelIds = [];
        labelIds.forEach(lid => {
            const actualId = typeof lid === 'object' && lid !== null ? lid.id : lid;

            let code = '-';
            let noteType = 'Desconhecido';
            let valor = 0;
            let status = 'desconhecido';

            const enrichedLbl = labelDataArray.find(l => String(l.id) === String(actualId));
            if (enrichedLbl) {
                code = enrichedLbl.code;
                noteType = enrichedLbl.note_type;
                valor = dashboard.getLabelValue(enrichedLbl.note_type);
                status = enrichedLbl.status || 'desconhecido';
            } else {
                const lbl = allLabels.find(x => String(x.id) === String(actualId));
                code = lbl ? lbl.code : '-';
                noteType = lbl ? lbl.note_type : 'Desconhecido';
                valor = lbl ? dashboard.getLabelValue(lbl.note_type) : 0;
                status = lbl ? (lbl.status || 'desconhecido') : 'desconhecido';
            }

            items.push({ actualId, code, noteType, valor, status });
        });
        return items;
    },

    _renderTypeSummary(items, assemblyId, activeTypeFilter) {
        const typeMap = {};
        items.forEach(item => {
            const t = String(item.noteType).toLowerCase();
            if (!typeMap[t]) typeMap[t] = { count: 0, total: 0 };
            typeMap[t].count++;
            typeMap[t].total += item.valor;
        });

        const typeConfig = [
            { key: '2',     label: 'Tipo 2',  color: '#3498db' },
            { key: '5',     label: 'Tipo 5',  color: '#9b59b6' },
            { key: '10',    label: 'Tipo 10', color: '#722f37' },
            { key: 'bloco', label: 'Bloco',   color: '#e67e22' },
            { key: 'moedas',label: 'Moedas',  color: '#f1c40f' },
            { key: 'moedas_miudas',label: 'Moedas Miúdas',  color: '#2ecc71' }
        ];

        let html = '';
        typeConfig.forEach(tc => {
            const data = typeMap[tc.key];
            if (data && data.count > 0) {
                const isActive = activeTypeFilter === tc.key;
                const bgColor = isActive ? 'var(--primary)' : 'var(--bg-card)';
                const textColor = isActive ? '#fff' : 'var(--text-primary)';
                const borderColor = isActive ? 'var(--primary)' : 'var(--border-color)';
                const spanBg = isActive ? 'rgba(255,255,255,0.2)' : `${tc.color}22`;
                const spanText = isActive ? '#fff' : tc.color;
                
                html += `<div onclick="event.stopPropagation(); desmontagem.filterByType(${assemblyId}, '${tc.key}')" style="cursor:pointer; transition: all 0.15s ease; display:inline-flex; align-items:center; gap:0.4rem; margin-right:1rem; margin-top:0.3rem; background: ${bgColor}; color: ${textColor}; padding: 0.3rem 0.7rem; border-radius:6px; border: 1px solid ${borderColor}; border-left:3px solid ${isActive ? '#fff' : tc.color}; font-size:0.85rem;">
                    <strong>${tc.label}</strong>
                    <span style="background:${spanBg}; color:${spanText}; padding:0.1rem 0.4rem; border-radius:4px; font-weight:700;">${data.count}</span>
                    <span style="color:${isActive ? 'rgba(255,255,255,0.7)' : 'var(--text-muted)'};">&bull;</span>
                    <span style="color:${isActive ? '#fff' : 'var(--success-color)'}; font-weight:600;">${dashboard.formatCurrency(data.total)}</span>
                </div>`;
            }
        });

        return html;
    },

    filterByType(assemblyId, typeKey) {
        if (!this.assemblyTypeFilter) this.assemblyTypeFilter = {};
        if (this.assemblyTypeFilter[assemblyId] === typeKey) {
            delete this.assemblyTypeFilter[assemblyId];
        } else {
            this.assemblyTypeFilter[assemblyId] = typeKey;
        }
        this.renderHistory();
    },

    async start() {
        const select = document.getElementById('desmontagemEventSelect');
        if (select) {
            select.innerHTML = '<option value="" disabled selected>Carregando eventos...</option>';
        }
        document.getElementById('desmontagemEventError').classList.add('hidden');
        
        try {
            const response = await app.apiRequest(`/api/fluxo`);
            if (response.ok) {
                this.fluxoData = await response.json();
                this.populateSelect();
            }
        } catch (e) {
            console.error('Erro ao carregar dados do fluxo:', e);
            if (select) select.innerHTML = '<option value="" disabled selected>Erro ao carregar eventos</option>';
        }

        document.getElementById('desmontagemEventModal').classList.add('active');
        // Resetar o checkbox ao abrir
        const check = document.getElementById('desmontagemShowFinalized');
        if (check) check.checked = false;
        
        setTimeout(() => { if(select) select.focus(); }, 100);
    },

    populateSelect() {
        const select = document.getElementById('desmontagemEventSelect');
        const showFinalized = document.getElementById('desmontagemShowFinalized') ? document.getElementById('desmontagemShowFinalized').checked : false;
        
        if (!select || !this.fluxoData) return;

        // Filtra eventos montados
        let montados = this.fluxoData.filter(e => e.event_name && e.total_montado > 0);
        
        select.innerHTML = '<option value="" disabled selected>Selecione um evento...</option>';
        
        if (montados.length === 0) {
            select.innerHTML = '<option value="" disabled selected>Nenhum evento montado disponível</option>';
            return;
        }

        let hasOptions = false;

        montados.forEach(e => {
            const montado = parseFloat(e.total_montado) || 0;
            const desmontado = parseFloat(e.total_desmontado) || 0;
            const isFinalized = Boolean(e.is_finalized);
            const isPartial = !isFinalized && desmontado > 0;

            // Se for finalizado e a caixa não estiver marcada, ignora
            if (isFinalized && !showFinalized) return;
            
            const option = document.createElement('option');
            option.value = e.event_id || e.event_name;
            
            let montadoDateStr = '';
            try {
                if (e.last_updated || e.created_at) {
                    const dateObj = new Date(e.last_updated || e.created_at);
                    montadoDateStr = ` (${String(dateObj.getDate()).padStart(2, '0')}/${String(dateObj.getMonth() + 1).padStart(2, '0')})`;
                }
            } catch(ex) {}
            
            if (isFinalized) {
                option.textContent = `${e.event_name}${montadoDateStr} (✅ Finalizado)`;
            } else if (isPartial) {
                option.textContent = `${e.event_name}${montadoDateStr} (⏳ Parcial: -R$ ${desmontado.toFixed(2)})`;
            } else {
                option.textContent = `${e.event_name}${montadoDateStr}`;
            }
            
            select.appendChild(option);
            hasOptions = true;
        });

        if (!hasOptions) {
            select.innerHTML = '<option value="" disabled selected>Nenhum evento pendente disponível</option>';
        }

        select.onchange = (e) => {
            const selectedEventIdOrName = e.target.value;
            const eventInfo = this.fluxoData.find(evt => 
                (evt.event_id && String(evt.event_id) === String(selectedEventIdOrName)) || 
                (evt.event_name && evt.event_name === selectedEventIdOrName)
            );
            if (eventInfo && eventInfo.manager_ids && eventInfo.manager_ids.length > 0) {
                this.populateManagersSelect('desmontagemActiveManagers', eventInfo.manager_ids);
            } else {
                this.populateManagersSelect('desmontagemActiveManagers', []);
            }
        };
    },

    closeModal() {
        document.getElementById('desmontagemEventModal').classList.remove('active');
    },

    populateManagersSelect(selectId, selectedIds = []) {
        if (typeof utils !== 'undefined' && typeof utils.renderManagerSelector === 'function') {
            utils.renderManagerSelector(selectId, selectedIds, (ids) => {
                if (selectId === 'desmontagemActiveManagers') {
                    this.activeManagerIds = ids.map(id => String(id));
                }
            });
        } else {
            // Fallback: show selected managers as text
            const el = document.getElementById(selectId);
            if (el && window._activeManagers) {
                const names = window._activeManagers
                    .filter(m => selectedIds.includes(String(m.id)))
                    .map(m => m.name);
                el.textContent = names.length > 0 ? names.join(', ') : 'Nenhum selecionado';
                el.style.color = names.length > 0 ? 'var(--text-color)' : 'var(--text-muted)';
                el.style.fontSize = '0.85rem';
            }
        }
    },

    updateActiveManagers() {
        const managerSelect = document.getElementById('desmontagemActiveManagers');
        if (managerSelect && typeof managerSelect.getSelectedIds === 'function') {
            this.activeManagerIds = managerSelect.getSelectedIds().map(id => String(id));
        }
    },

    _showConclusionModal(hasBreakage, falta, totalMontado, projectedFinalTotal) {
        return new Promise((resolve) => {
            const old = document.getElementById('managerConclusionModal');
            if (old) old.remove();

            const overlay = document.createElement('div');
            overlay.id = 'managerConclusionModal';
            overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.7);z-index:10000;display:flex;align-items:center;justify-content:center;';

            const modal = document.createElement('div');
            modal.style.cssText = 'background:var(--bg-card, #1e1e1e);border-radius:12px;padding:1rem 1.25rem;max-width:560px;width:92%;box-shadow:0 8px 32px rgba(0,0,0,0.5);border:1px solid var(--border-color, #333);max-height:94vh;overflow-y:auto;';

            let extraHtml = '';
            if (hasBreakage) {
                const isSobra = falta < 0;
                const absFalta = Math.abs(falta);
                const alertColor = isSobra ? 'rgba(46, 204, 113, 0.1)' : 'rgba(231, 76, 60, 0.1)';
                const borderColor = isSobra ? 'var(--success-color)' : 'var(--error-color)';
                const alertTitle = isSobra ? '📈 Atenção: Sobra Identificada' : '⚠️ Atenção: Quebra/Falta Identificada';
                const diffLabel = isSobra ? 'Sobra' : 'Falta';
                const diffColor = isSobra ? 'var(--success-color)' : 'var(--error-color)';
                const optionsHtml = isSobra ? `
                    <div style="margin-bottom: 0.55rem;">
                        <label for="conclusionUnjustifiedSurplusCheckbox" style="display: flex; align-items: center; gap: 0.55rem; padding: 0.45rem 0.7rem; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-tertiary); cursor: pointer; user-select: none;">
                            <input type="checkbox" id="conclusionUnjustifiedSurplusCheckbox" style="width: 16px; height: 16px; cursor: pointer; accent-color: var(--success-color, #2ecc71); flex-shrink: 0;">
                            <div style="line-height: 1.2;">
                                <strong style="color: var(--text-color); font-size: 0.88rem;">Sobra não justificada</strong>
                                <span style="font-size: 0.76rem; color: var(--text-muted); margin-left: 0.3rem;">(preenche a justificativa automaticamente)</span>
                            </div>
                        </label>
                    </div>
                ` : `
                    <div style="margin-bottom: 0.55rem; display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem;">
                        <label for="conclusionTeamPaymentCheckbox" style="display: flex; align-items: center; gap: 0.5rem; padding: 0.45rem 0.65rem; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-tertiary); cursor: pointer; user-select: none;">
                            <input type="checkbox" id="conclusionTeamPaymentCheckbox" style="width: 16px; height: 16px; cursor: pointer; accent-color: var(--primary); flex-shrink: 0;">
                            <div style="line-height: 1.15;">
                                <strong style="color: var(--text-color); font-size: 0.84rem;">👷 Pagamento Equipe</strong>
                                <div style="font-size: 0.72rem; color: var(--text-muted);">Justificativa opcional</div>
                            </div>
                        </label>
                        <label for="conclusionNegativeClosingCheckbox" style="display: flex; align-items: center; gap: 0.5rem; padding: 0.45rem 0.65rem; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-tertiary); cursor: pointer; user-select: none;">
                            <input type="checkbox" id="conclusionNegativeClosingCheckbox" style="width: 16px; height: 16px; cursor: pointer; accent-color: #f59e0b; flex-shrink: 0;">
                            <div style="line-height: 1.15;">
                                <strong style="color: var(--text-color); font-size: 0.84rem;">📉 Fechamento Negativo</strong>
                                <div style="font-size: 0.72rem; color: var(--text-muted);">Justificativa opcional</div>
                            </div>
                        </label>
                    </div>
                `;

                const transactedHtml = !isSobra ? `
                    <div style="margin-bottom: 0.6rem;">
                        <label style="display: block; font-weight: bold; font-size: 0.86rem; margin-bottom: 0.25rem; color: var(--text-color);">💵 Valor Total Transacionado em Dinheiro</label>
                        <input type="text" id="conclusionTransactedInput" placeholder="R$ 0,00" style="width: 100%; padding: 0.45rem 0.7rem; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-tertiary); color: var(--text-color); font-size: 0.92rem; box-sizing: border-box;">
                        <p id="conclusionToleranceMsg" style="display: none; margin: 0.25rem 0 0 0; font-size: 0.78rem; color: var(--text-muted);"></p>
                    </div>
                ` : '';

                extraHtml = `
                    <div style="background: ${alertColor}; border-left: 4px solid ${borderColor}; padding: 0.55rem 0.8rem; margin-bottom: 0.6rem; border-radius: 4px;">
                        <h4 style="margin: 0 0 0.25rem 0; font-size: 0.9rem; color: ${borderColor};">${alertTitle}</h4>
                        <div style="display: flex; flex-wrap: wrap; gap: 0.3rem 1.1rem; font-size: 0.85rem;">
                            <span>Valor Montado: <strong>R$ ${totalMontado.toFixed(2)}</strong></span>
                            <span>Valor Desmontado: <strong>R$ ${projectedFinalTotal.toFixed(2)}</strong></span>
                            <span>${diffLabel}: <strong style="color: ${diffColor};">R$ ${absFalta.toFixed(2)}</strong></span>
                        </div>
                    </div>

                    ${transactedHtml}

                    ${optionsHtml}

                    <div style="margin-bottom: 0.6rem;">
                        <label id="conclusionJustificationLabel" style="display: block; font-weight: bold; font-size: 0.86rem; margin-bottom: 0.25rem; color: var(--text-color);">📝 Justificativa <span style="color: var(--error-color);">(Obrigatória)</span></label>
                        <textarea id="conclusionJustificationInput" rows="2" placeholder="${isSobra ? 'Explique o motivo da sobra...' : 'Explique o motivo da quebra...'}" style="width: 100%; padding: 0.45rem 0.7rem; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-tertiary); color: var(--text-color); font-size: 0.9rem; resize: none; box-sizing: border-box;"></textarea>
                    </div>
                `;
            }

            modal.innerHTML = `
                <h3 style="margin:0 0 0.6rem 0;font-size:1.05rem;color:var(--text-color, #fff);">✅ Concluir Desmontagem</h3>
                
                ${extraHtml}

                <div style="margin-bottom: 0.75rem;">
                    <label style="display: block; font-weight: bold; font-size: 0.86rem; margin-bottom: 0.25rem; color: var(--text-color);">👤 Gerente Responsável <span style="font-weight: normal; color: var(--text-muted, #aaa); font-size: 0.78rem;">(opcional)</span></label>
                    <div id="managerConclusionSelect"></div>
                </div>

                <div style="display:flex;gap:0.5rem;justify-content:flex-end;">
                    <button id="managerConclusionCancel" class="btn btn-secondary" style="padding:0.45rem 1.1rem;font-size:0.9rem;">Cancelar</button>
                    <button id="managerConclusionConfirm" class="btn btn-primary" style="padding:0.45rem 1.1rem;font-size:0.9rem;">Confirmar</button>
                </div>
            `;

            overlay.appendChild(modal);
            document.body.appendChild(overlay);

            this.populateManagersSelect('managerConclusionSelect', this.activeManagerIds || []);

            if (hasBreakage) {
                const isSobra = falta < 0;
                const transactedInput = document.getElementById('conclusionTransactedInput');
                const teamPaymentCb = document.getElementById('conclusionTeamPaymentCheckbox');
                const negativeClosingCb = document.getElementById('conclusionNegativeClosingCheckbox');
                const unjustifiedSurplusCb = document.getElementById('conclusionUnjustifiedSurplusCheckbox');
                const justInputElInit = document.getElementById('conclusionJustificationInput');
                const UNJUSTIFIED_SURPLUS_TEXT = 'SOBRA NÃO JUSTIFICADA';
                let previousCustomSurplusText = '';

                if (unjustifiedSurplusCb && justInputElInit) {
                    if (this.editingId && this.editingUnjustifiedSurplus) {
                        unjustifiedSurplusCb.checked = true;
                        justInputElInit.value = UNJUSTIFIED_SURPLUS_TEXT;
                    }
                    unjustifiedSurplusCb.addEventListener('change', () => {
                        if (unjustifiedSurplusCb.checked) {
                            const current = justInputElInit.value.trim();
                            if (current && current.toUpperCase() !== UNJUSTIFIED_SURPLUS_TEXT) {
                                previousCustomSurplusText = justInputElInit.value;
                            }
                            justInputElInit.value = UNJUSTIFIED_SURPLUS_TEXT;
                        } else {
                            if (justInputElInit.value.trim().toUpperCase() === UNJUSTIFIED_SURPLUS_TEXT) {
                                justInputElInit.value = previousCustomSurplusText || '';
                            }
                            justInputElInit.focus();
                        }
                    });
                    justInputElInit.addEventListener('input', () => {
                        if (unjustifiedSurplusCb.checked && justInputElInit.value.trim() === '') {
                            unjustifiedSurplusCb.checked = false;
                        }
                    });
                }

                const updateBreakageUi = (fromInputEvent = false) => {
                    let rawDigits = transactedInput ? transactedInput.value.replace(/\D/g, '') : '';
                    const hasTypedValue = rawDigits !== '';
                    if (rawDigits === '') rawDigits = '0';
                    const num = parseInt(rawDigits, 10) / 100;
                    if (fromInputEvent && transactedInput) {
                        transactedInput.value = dashboard.formatCurrency(num);
                    }

                    const msgEl = document.getElementById('conclusionToleranceMsg');
                    const justLabelEl = document.getElementById('conclusionJustificationLabel');
                    const justInputEl = document.getElementById('conclusionJustificationInput');
                    const isTeamPayment = !isSobra && Boolean(teamPaymentCb && teamPaymentCb.checked);
                    const isNegativeClosing = !isSobra && Boolean(negativeClosingCb && negativeClosingCb.checked);
                    const activeReasons = [
                        isTeamPayment ? 'Pagamento Equipe' : null,
                        isNegativeClosing ? 'Fechamento Negativo' : null
                    ].filter(Boolean);
                    const hasExemption = activeReasons.length > 0;
                    const reasonLabel = activeReasons.join(' + ');

                    if (isSobra) {
                        if (msgEl) {
                            msgEl.innerHTML = hasTypedValue
                                ? `<span style="color: var(--warning-color);">Sobra identificada. Justificativa obrigatória.</span>`
                                : '';
                        }
                        if (justLabelEl) justLabelEl.innerHTML = '📝 Justificativa <span style="color: var(--error-color);">(Obrigatória)</span>';
                    } else if (hasExemption) {
                        const tolerance = num * 0.0025;
                        if (justLabelEl) justLabelEl.innerHTML = `📝 Justificativa <span style="color: var(--success-color);">(Opcional — ${reasonLabel})</span>`;
                        if (justInputEl) justInputEl.placeholder = `Observação adicional sobre ${reasonLabel.toLowerCase()} (opcional)...`;
                        if (msgEl) {
                            msgEl.innerHTML = num > 0
                                ? `Tolerância (0,25%): <strong>R$ ${tolerance.toFixed(2)}</strong> • <span style="color: var(--success-color); font-weight: 600;">${reasonLabel} ativo (justificativa opcional).</span>`
                                : `<span style="color: var(--success-color); font-weight: 600;">${reasonLabel} ativo — justificativa não obrigatória.</span>`;
                        }
                    } else {
                        const tolerance = num * 0.0025; // 0.25%
                        if (justInputEl) justInputEl.placeholder = 'Explique o motivo da quebra...';
                        if (falta > tolerance) {
                            if (msgEl) {
                                msgEl.innerHTML = hasTypedValue
                                    ? `Tolerância (0,25%): <strong>R$ ${tolerance.toFixed(2)}</strong>. <span style="color: var(--error-color);">A falta SUPEROU a tolerância. O VALOR DEVE SER REPOSTO PELO GERENTE.</span>`
                                    : '';
                            }
                            if (justLabelEl) justLabelEl.innerHTML = '📝 Justificativa <span style="color: var(--error-color);">(Obrigatória)</span>';
                        } else {
                            if (msgEl) {
                                msgEl.innerHTML = `Tolerância (0,25%): <strong>R$ ${tolerance.toFixed(2)}</strong>. <span style="color: var(--success-color);">A falta está DENTRO da tolerância.</span>`;
                            }
                            if (justLabelEl) justLabelEl.innerHTML = '📝 Justificativa <span style="color: var(--text-muted);">(Opcional)</span>';
                        }
                    }
                    if (msgEl) {
                        msgEl.style.display = msgEl.innerHTML ? 'block' : 'none';
                    }
                };

                if (transactedInput) {
                    transactedInput.addEventListener('input', () => updateBreakageUi(true));
                }
                if (teamPaymentCb) {
                    if (this.editingId && this.editingTeamPayment) {
                        teamPaymentCb.checked = true;
                    }
                    teamPaymentCb.addEventListener('change', () => {
                        if (teamPaymentCb.checked && negativeClosingCb) {
                            negativeClosingCb.checked = false;
                        }
                        updateBreakageUi(false);
                    });
                }
                if (negativeClosingCb) {
                    if (this.editingId && this.editingNegativeClosing && !(teamPaymentCb && teamPaymentCb.checked)) {
                        negativeClosingCb.checked = true;
                    }
                    negativeClosingCb.addEventListener('change', () => {
                        if (negativeClosingCb.checked && teamPaymentCb) {
                            teamPaymentCb.checked = false;
                        }
                        updateBreakageUi(false);
                    });
                }
                if (this.editingId && (this.editingTeamPayment || this.editingNegativeClosing)) {
                    updateBreakageUi(false);
                }
            }

            document.getElementById('managerConclusionConfirm').onclick = () => {
                const select = document.getElementById('managerConclusionSelect');
                const selectedManagerIds = select && typeof select.getSelectedIds === 'function'
                    ? select.getSelectedIds().map(id => String(id))
                    : [];

                let transactedValue = 0;
                let justification = null;
                let isTeamPayment = false;
                let isNegativeClosing = false;

                if (hasBreakage) {
                    const isSobra = falta < 0;
                    const transactedInputEl = document.getElementById('conclusionTransactedInput');
                    const transactedStr = (!isSobra && transactedInputEl) ? transactedInputEl.value : '';
                    let val = transactedStr.replace(/\D/g, '');
                    if (val === '') val = '0';
                    transactedValue = parseInt(val, 10) / 100;
                    
                    const tolerance = transactedValue * 0.0025;
                    let rawJustification = document.getElementById('conclusionJustificationInput').value.trim();
                    const unjustifiedCb = document.getElementById('conclusionUnjustifiedSurplusCheckbox');
                    if (isSobra && unjustifiedCb && unjustifiedCb.checked && !rawJustification) {
                        rawJustification = 'SOBRA NÃO JUSTIFICADA';
                    }
                    const teamCb = document.getElementById('conclusionTeamPaymentCheckbox');
                    const negCb = document.getElementById('conclusionNegativeClosingCheckbox');
                    isTeamPayment = !isSobra && Boolean(teamCb && teamCb.checked);
                    isNegativeClosing = !isSobra && Boolean(negCb && negCb.checked);
                    const hasExemption = isTeamPayment || isNegativeClosing;
                    
                    if (isSobra && !rawJustification) {
                        alert('A justificativa é obrigatória quando há sobra na desmontagem.');
                        return;
                    }
                    if (!isSobra && !hasExemption && !rawJustification && falta > tolerance) {
                        alert('A justificativa é obrigatória porque a falta está acima da tolerância (0,25%).');
                        return;
                    }
                    
                    const absFalta = Math.abs(falta);
                    let justText;
                    if (hasExemption) {
                        const reasonPrefix = [
                            isTeamPayment ? 'Pagamento Equipe' : null,
                            isNegativeClosing ? 'Fechamento Negativo' : null
                        ].filter(Boolean).join(' + ');
                        justText = rawJustification
                            ? `${reasonPrefix} — ${rawJustification}`
                            : reasonPrefix;
                    } else {
                        justText = rawJustification || (isSobra ? 'Sobra registrada' : 'Falta dentro da tolerância (Automático)');
                    }
                    const label = isSobra ? 'Sobra' : 'Falta';
                    justification = isSobra
                        ? `[${label}: R$ ${absFalta.toFixed(2)}] ` + justText
                        : `[${label}: R$ ${absFalta.toFixed(2)} | Transacionado: R$ ${transactedValue.toFixed(2)} | Tolerância: R$ ${tolerance.toFixed(2)}] ` + justText;
                }

                const toleranceCalc = transactedValue * 0.0025;
                overlay.remove();
                resolve({ selectedManagerIds, transactedValue, justification, isTeamPayment, isNegativeClosing, breakageValue: hasBreakage ? Math.abs(falta) : 0, toleranceValue: (hasBreakage && falta > 0) ? toleranceCalc : 0, withinTolerance: (hasBreakage && falta > 0) ? (Math.abs(falta) <= toleranceCalc) : null });
            };

            document.getElementById('managerConclusionCancel').onclick = () => {
                overlay.remove();
                resolve(null);
            };
        });
    },

    async confirmStart() {
        const select = document.getElementById('desmontagemEventSelect');
        const input = select ? select.value : '';
        const err = document.getElementById('desmontagemEventError');
        
        const selectedManagerIds = [];
        if (!input) {
            err.textContent = 'Selecione um evento para iniciar a desmontagem.';
            err.classList.remove('hidden');
            return;
        }

        let actualEventName = '';
        if (this.fluxoData) {
            const eventInfo = this.fluxoData.find(e => (e.event_id && String(e.event_id) === String(input)) || (e.event_name && e.event_name === input));

            if (!eventInfo) {
                err.textContent = 'Este evento não existe na guia de Montagem. Inicie uma desmontagem de um evento válido.';
                err.classList.remove('hidden');
                return;
            }
            this.eventId = eventInfo.event_id || null;
            actualEventName = eventInfo.event_name;
        }

        // --- PREVENIR TROCO DUPLICADO ---
        try {
            app.showLoading('Iniciando desmontagem...');
            const existingDisassembly = (this.historyData || []).find(d => 
                !d.is_pending && 
                d.event_name && 
                d.event_name.trim().toLowerCase() === actualEventName.trim().toLowerCase() &&
                ((!d.event_id && !this.eventId) || (String(d.event_id) === String(this.eventId)))
            );

            if (existingDisassembly) {
                this.activeManagerIds = selectedManagerIds;
                this.closeModal();
                app.hideLoading();
                utils.showToast('Retomando desmontagem existente...', 'info');
                return this.editDisassembly(existingDisassembly.id);
            }
            // --------------------------------

            this.activeManagerIds = selectedManagerIds;
            this.closeModal();
            await this.startSpecific(actualEventName, this.eventId);
        } catch (error) {
            console.error('Erro ao iniciar desmontagem:', error);
            app.hideLoading();
            utils.showToast('Erro ao iniciar desmontagem: ' + error.message, 'error');
        }
    },

    _updateCancelButtonLabel() {
        const cancelBtn = document.querySelector('#desmontagemContent button[onclick="desmontagem.stop()"]');
        if (cancelBtn) {
            cancelBtn.innerHTML = this.returnToView === 'fluxo'
                ? '🛑 Cancelar (Voltar ao Fluxo)'
                : '🛑 Cancelar (Sair)';
        }
    },

    async openFromFluxo(eventName, eventId) {
        const cleanName = String(eventName || '').trim();
        const cleanId = eventId && String(eventId).trim() !== '' ? String(eventId).trim() : null;
        if (!cleanName && !cleanId) return;

        app.showLoading('Abrindo desmontagem do evento...');
        try {
            let candidates = [];
            if (cleanId) {
                const res = await app.apiRequest(`/api/disassemblies?event_id=${encodeURIComponent(cleanId)}`);
                if (res.ok) {
                    const list = await res.json();
                    if (Array.isArray(list)) candidates = list;
                }
            }
            if (candidates.length === 0 && cleanName) {
                const resByName = await app.apiRequest(`/api/disassemblies?event_name=${encodeURIComponent(cleanName)}`);
                if (resByName.ok) {
                    const listByName = await resByName.json();
                    if (Array.isArray(listByName)) {
                        candidates = listByName.filter(d => !cleanId || !d.event_id || String(d.event_id) === cleanId);
                    }
                }
            }

            // Trocar para a aba de Desmontagem sem disparar loadHistory redundante
            app.switchTab('labels', { skipInit: true, preserveReturnToView: true });

            if (candidates.length > 0) {
                // Preferir registro concluído ou o mais recente
                const targetDis = candidates.find(d => Number(d.is_total) === 1 || (d.justification && String(d.justification).trim() !== '')) || candidates[0];
                await this.editDisassembly(targetDis.id, { returnToView: 'fluxo', preloadedRecord: targetDis });
            } else {
                await this.startSpecific(cleanName, cleanId, { returnToView: 'fluxo' });
            }
        } catch (error) {
            console.error('Erro ao abrir desmontagem a partir do Fluxo:', error);
            this.returnToView = null;
            app.hideLoading();
            alert('Erro ao abrir a desmontagem deste evento: ' + (error.message || 'Falha de conexão'));
        }
    },

    async startSpecific(eventName, eventId, options = {}) {
        app.showLoading('Carregando desmontagem...');
        // Obter os dados de fluxo primeiro, pois confirmStart e onScanSuccess precisam deles para validar
        try {
            const response = await app.apiRequest(`/api/fluxo`);
            if (response.ok) {
                this.fluxoData = await response.json();
            }
        } catch (e) {
            console.error('Erro ao carregar dados do fluxo:', e);
        }

        this.returnToView = options.returnToView || null;
        this._updateCancelButtonLabel();
        this.eventName = eventName;
        this.eventId = eventId || null;
        this.totalDesmontadoAnterior = 0;
        // Nova sessão: nunca herdar estado de edição/montagens de uma sessão anterior
        this.editingId = null;
        this.editingOriginalValue = 0;
        this.editingTeamPayment = false;
        this.editingNegativeClosing = false;
        this.editingUnjustifiedSurplus = false;
        this.loadedAssemblies = [];
        this.activeManagerIds = [];

        if (this.fluxoData) {
            const evtInfo = this.fluxoData.find(e => 
                (e.event_id && String(e.event_id) === String(this.eventId)) || 
                (e.event_name && e.event_name.trim().toLowerCase() === String(this.eventName).trim().toLowerCase())
            );
            if (evtInfo) {
                this.totalDesmontadoAnterior = parseFloat(evtInfo.total_desmontado) || 0;
                if (!this.activeManagerIds || this.activeManagerIds.length === 0) {
                    if (evtInfo.manager_ids) {
                        this.activeManagerIds = evtInfo.manager_ids.map(id => String(id));
                    }
                }
            }
        }

        this.totalValue = 0;
        this.scannedLabels = [];
        this.looseChangeEntries = [];
        this._lcNextId = 1;
        this.promptedConclusionTotal = 0;
        this.renderLooseChangeEntries();
        this.closeModal();

        document.getElementById('btnStartDesmontagem').classList.add('hidden');
        document.getElementById('desmontagemContent').classList.remove('hidden');
        document.getElementById('desmontagemActiveHeader').classList.remove('hidden');
        const historyContainer = document.getElementById('desmontagemHistoryContainer');
        if (historyContainer) historyContainer.classList.add('hidden');
        document.getElementById('desmontagemEventName').textContent = this.eventName;
        this.populateManagersSelect('desmontagemActiveManagers', this.activeManagerIds || []);

        this.updateTable();
        this.loadAssembliesAndInitScanner();
        
        window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    async loadAssembliesAndInitScanner() {
        try {
            // Load assemblies strictly for the current event to validate labels.
            // DO NOT use start_date/end_date, otherwise assemblies created months ago for this event won't be found!
            let assembliesUrl = `/api/assemblies?_t=${Date.now()}`;
            if (this.eventId) {
                assembliesUrl += `&event_id=${encodeURIComponent(this.eventId)}`;
            } else if (this.eventName) {
                assembliesUrl += `&event_name=${encodeURIComponent(this.eventName)}`;
            }
            
            const response = await app.apiRequest(assembliesUrl);
            if (response.ok) {
                let data = await response.json(); 
                this.loadedAssemblies = data.filter(a => a.status !== 'cancelado' && a.status !== 'parcial');
            } else {
                this.loadedAssemblies = [];
                console.warn('Não foi possível carregar as montagens prévias.');
            }
        } catch (error) {
            console.error('Erro ao buscar assemblies:', error);
            this.loadedAssemblies = [];
        }

        try {
            // Carregar desmontagens anteriores do mesmo evento (Opção A: Visualizar o que já foi desmontado)
            let disUrl = `/api/disassemblies?event_name=${encodeURIComponent(this.eventName)}`;
            if (this.eventId) disUrl += `&event_id=${encodeURIComponent(this.eventId)}`;
            const disRes = await app.apiRequest(disUrl);
            if (disRes.ok) {
                const disassemblies = await disRes.json();
                this.totalPreviousLooseChange = 0;
                const allLabels = dashboard.data || [];
                
                disassemblies.forEach(d => {
                    if (this.editingId && String(d.id) === String(this.editingId)) return;

                    this.totalPreviousLooseChange += parseFloat(d.loose_change || 0);
                    
                    // Preferir scanned_labels_data (enriquecido pela API com note_type e code)
                    const enrichedData = d.scanned_labels_data || [];
                    
                    if (enrichedData.length > 0) {
                        enrichedData.forEach(lbl => {
                            this.scannedLabels.push({
                                id: lbl.id,
                                code: lbl.code || '-',
                                note_type: lbl.note_type || 'Desconhecido',
                                scanned_at: d.created_at,
                                isLoaded: true
                            });
                        });
                    } else if (d.scanned_labels) {
                        // Fallback: parsear labels crus
                        try {
                            const arr = JSON.parse(d.scanned_labels);
                            arr.forEach(lbl => {
                                let loadedLabel = typeof lbl === 'object' && lbl !== null ? { ...lbl, isLoaded: true, scanned_at: d.created_at } : { id: lbl, isLoaded: true, scanned_at: d.created_at };
                                
                                if (!loadedLabel.note_type) {
                                    const found = allLabels.find(x => String(x.id) === String(loadedLabel.id));
                                    if (found) {
                                        loadedLabel.note_type = found.note_type;
                                        loadedLabel.code = loadedLabel.code || found.code;
                                    }
                                }
                                
                                this.scannedLabels.push(loadedLabel);
                            });
                        } catch (e) {
                            console.error('Erro ao parsear scanned_labels anteriores', e);
                        }
                    }
                });
                
                // Recalcular total da tela (etiquetas lidas + trocos avulsos anteriores)
                this.totalValue = this.scannedLabels.reduce((sum, l) => {
                    return sum + dashboard.getLabelValue(l.note_type);
                }, 0) + this.totalPreviousLooseChange;
                
                this.updateTable();
            }
        } catch (error) {
            console.error('Erro ao buscar disassemblies anteriores:', error);
        }
        
        this.initScanner();
        app.hideLoading();
    },

    stop() {
        this._cleanup();
    },

    _cleanup() {
        const targetReturnView = this.returnToView;
        this.returnToView = null;
        this._updateCancelButtonLabel();
        this.isScanning = false;
        this.editingId = null;
        this.editingOriginalValue = 0;
        this.editingTeamPayment = false;
        this.editingNegativeClosing = false;
        this.editingUnjustifiedSurplus = false;
        this.totalPreviousLooseChange = 0;
        this.looseChangeEntries = [];
        this.activeManagerIds = [];
        this._lcNextId = 1;
        this.promptedConclusionTotal = 0;
        this.eventId = null;
        this.eventName = '';
        this.renderLooseChangeEntries();
        this.totalValue = 0;
        this.scannedLabels = [];
        this.typeFilter = null;
        this.expandedDisassemblies = new Set();
        if (this.assemblyTypeFilter) this.assemblyTypeFilter = {};
        
        const input = document.getElementById('desmontagemScannerInput');
        if (input) {
            input.value = '';
            input.onkeyup = null;
            input.oninput = null;
        }

        const filterEvent = document.getElementById('desmontagemFilterEvent');
        if (filterEvent) {
            filterEvent.value = '';
        }

        document.getElementById('btnStartDesmontagem').classList.remove('hidden');
        document.getElementById('desmontagemContent').classList.add('hidden');
        document.getElementById('desmontagemActiveHeader').classList.add('hidden');
        document.getElementById('desmontagemHistoryContainer').classList.remove('hidden');

        // Reabilitar os botoes de salvar para as proximas operacoes
        const btns = document.querySelectorAll('button[onclick^="desmontagem.save"]');
        btns.forEach(b => { 
            b.disabled = false; 
            if (b.dataset.originalHtml) b.innerHTML = b.dataset.originalHtml; 
        });

        if (targetReturnView === 'fluxo' && typeof app !== 'undefined' && typeof app.switchTab === 'function') {
            app.switchTab('fluxo', { fromDesmontagemReturn: true });
            return;
        }

        // Dar tempo ao browser para pintar o DOM (container visível) antes de carregar dados
        setTimeout(() => {
            this.applyPresetFilter();
        }, 100);
    },

    initScanner() {
        this.isScanning = true;
        this._prefetchLabels();
        // Semear cache imediato com etiquetas já enriquecidas das montagens carregadas
        if (Array.isArray(this.loadedAssemblies)) {
            this.loadedAssemblies.forEach(a => {
                if (Array.isArray(a.scanned_labels_data)) {
                    a.scanned_labels_data.forEach(lbl => this._upsertLabelCache(lbl));
                }
            });
        }
        const input = document.getElementById('desmontagemScannerInput');
        if (input) {
            input.value = '';
            // Só focar no scanner se o usuário NÃO estiver digitando no troco avulso
            const active = document.activeElement;
            const avulsoInput = document.getElementById('desmontagemTrocoAvulsoInput');
            const avulsoBtn = document.getElementById('desmontagemTrocoAvulsoBtn');
            if (active !== avulsoInput && active !== avulsoBtn) {
                input.focus();
            }
            
            document.querySelector('#desmontagemContent .scanner-container').onclick = () => {
                const cur = document.activeElement;
                if (cur !== avulsoInput && cur !== avulsoBtn) input.focus();
            };

            if (this._scanTimeout) clearTimeout(this._scanTimeout);

            input.onkeydown = (e) => {
                const now = Date.now();
                if (input.value === '') {
                    this._firstKeyTime = now;
                    this._keyCount = 0;
                }
                if (e.key === 'Enter') {
                    e.preventDefault();
                    if (this._scanTimeout) clearTimeout(this._scanTimeout);
                    const text = input.value.trim();
                    input.value = '';
                    if (text) {
                        const timeElapsed = now - (this._firstKeyTime || 0);
                        const isQR = (this._keyCount >= 5 && timeElapsed < 250);
                        this.onScanSuccess(text, isQR);
                    }
                    return;
                }
                this._keyCount++;
            };

            input.onkeyup = (e) => {
                if (e.key === 'Enter') {
                    if (this._scanTimeout) clearTimeout(this._scanTimeout);
                    const text = input.value.trim();
                    input.value = '';
                    if (text) {
                        const timeElapsed = Date.now() - (this._firstKeyTime || 0);
                        const isQR = (this._keyCount >= 5 && timeElapsed < 250);
                        this.onScanSuccess(text, isQR);
                    }
                }
            };

            input.oninput = (e) => {
                if (this._scanTimeout) clearTimeout(this._scanTimeout);
                const text = input.value.trim();
                if (text.length >= 32 && text.includes('-')) {
                    this._scanTimeout = setTimeout(() => {
                        this.onScanSuccess(text, true);
                        input.value = '';
                    }, 300);
                }
            };
        }
    },

    async onScanSuccess(decodedText, isQR = false) {
        if (!this.isScanning) return;

        let actuallyScanned = isQR;
        let finalCode = decodedText.trim();
        if (decodedText.includes(',')) {
            actuallyScanned = true;
            finalCode = decodedText.split(',')[0].trim();
        }

        if (!finalCode) return;
        const rawCodes = [finalCode];

        for (const code of rawCodes) {
            const isQRScan = actuallyScanned;
            const searchCode = code.toLowerCase();
            // Evitar duplicados
            if (this.scannedLabels.some(l => String(l.code).toLowerCase() === searchCode || String(l.id) === code)) {
                if (rawCodes.length === 1) {
                    this.playWarningBeep();
                    this.showErrorPopup(`A etiqueta já foi lida nesta desmontagem!`);
                }
                continue;
            }

            try {
                let matchedLabel = this._lookupCache(code);
                let matchedFromCache = !!matchedLabel;

                if (!matchedLabel) {
                    const isNumeric = /^\d+$/.test(code);
                    const idPrefixMatch = !isNumeric ? code.match(/^(\d+)[uU]/) : null;
                    const targetId = isNumeric ? code : (idPrefixMatch ? idPrefixMatch[1] : null);
                    
                    // Tentar por ID primeiro (funciona em 1 único request para número puro e para "{ID}U{USER}{TIMESTAMP}", inclusive recicladas)
                    if (targetId) {
                        try {
                            const res = await app.apiRequest(`/api/labels?ids=${targetId}&view=desmontagem`);
                            if (res.ok) {
                                const data = await res.json();
                                if (data && data.length > 0) matchedLabel = data[0];
                            }
                        } catch(e) {}
                    }
                    
                    // Se não encontrou por ID, tentar por código exato
                    if (!matchedLabel) {
                        try {
                            const res = await app.apiRequest(`/api/labels?exact_code=${encodeURIComponent(code)}&view=desmontagem`);
                            if (res.ok) {
                                const data = await res.json();
                                if (data && data.length > 0) matchedLabel = data[0];
                            }
                        } catch(e) {}
                    }

                    if (matchedLabel) {
                        this._upsertLabelCache(matchedLabel);
                    }
                }
                
                // Se encontrou, garantimos o formato do objeto original esperado abaixo
                if (matchedLabel) {
                        if (this.scannedLabels.some(l => String(l.id) === String(matchedLabel.id))) {
                            if (rawCodes.length === 1) {
                                this.playWarningBeep();
                                this.showErrorPopup(`A etiqueta #${matchedLabel.id} já foi adicionada nesta desmontagem!`);
                            }
                            continue;
                        } 
                        
                        // Validar se foi montada no evento selecionado
                        let foiMontada = false;
                        const normalizedTargetName = this.eventName.trim().toLowerCase();
                        
                        let eventAssemblies = [];
                        if (this.eventId) {
                            eventAssemblies = this.loadedAssemblies.filter(a => a.event_id && String(a.event_id) === String(this.eventId) && a.status !== 'cancelado' && a.status !== 'parcial');
                        } else {
                            eventAssemblies = this.loadedAssemblies.filter(a => a.event_name && a.event_name.trim().toLowerCase() === normalizedTargetName && a.status !== 'cancelado' && a.status !== 'parcial');
                        }

                        const checkLabelInAssemblies = (assembliesList) => {
                            for (const assembly of assembliesList) {
                                try {
                                    const labelsStr = assembly.scanned_labels ? String(assembly.scanned_labels) : '[]';
                                    const parsedLabels = JSON.parse(labelsStr === '' ? '[]' : labelsStr);
                                    if (parsedLabels.some(l => {
                                        if (typeof l === 'object' && l !== null) {
                                            return String(l.id) === String(matchedLabel.id) || 
                                                (l.code && matchedLabel.code && String(l.code).toLowerCase() === String(matchedLabel.code).toLowerCase());
                                        }
                                        return String(l) === String(matchedLabel.id) || 
                                            (matchedLabel.code && String(l).toLowerCase() === String(matchedLabel.code).toLowerCase());
                                    })) {
                                        return true;
                                    }
                                } catch(e) {}
                            }
                            return false;
                        };

                        foiMontada = checkLabelInAssemblies(eventAssemblies);

                        // Aceitar também etiquetas criadas diretamente na Desmontagem ("Nova Etiqueta") vinculadas a este evento
                        if (!foiMontada && matchedLabel) {
                            if (this.eventId && matchedLabel.event_id && String(matchedLabel.event_id) === String(this.eventId)) {
                                foiMontada = true;
                            } else if (!this.eventId && !matchedLabel.event_id && matchedLabel.event_name && matchedLabel.event_name.trim().toLowerCase() === normalizedTargetName) {
                                foiMontada = true;
                            }
                        }

                        if (!foiMontada && matchedFromCache) {
                            // Caso a etiqueta tenha sido criada/atualizada após o prefetch, reconsultar o backend
                            try {
                                const freshRes = await app.apiRequest(`/api/labels?ids=${encodeURIComponent(matchedLabel.id)}&view=desmontagem`);
                                if (freshRes.ok) {
                                    const freshData = await freshRes.json();
                                    if (Array.isArray(freshData) && freshData.length > 0) {
                                        matchedLabel = freshData[0];
                                        this._upsertLabelCache(matchedLabel);
                                        if (this.eventId && matchedLabel.event_id && String(matchedLabel.event_id) === String(this.eventId)) {
                                            foiMontada = true;
                                        } else if (!this.eventId && !matchedLabel.event_id && matchedLabel.event_name && matchedLabel.event_name.trim().toLowerCase() === normalizedTargetName) {
                                            foiMontada = true;
                                        }
                                    }
                                }
                            } catch (e) {}
                        }

                        if (!foiMontada) {
                            // Cache de montagens pode estar desatualizado (montagem editada após abrir a desmontagem):
                            // reconsultar o backend antes de rejeitar a etiqueta
                            try {
                                let refreshUrl = `/api/assemblies?simple=true&_t=${Date.now()}`;
                                if (this.eventId) refreshUrl += `&event_id=${encodeURIComponent(this.eventId)}`;
                                else if (this.eventName) refreshUrl += `&event_name=${encodeURIComponent(this.eventName)}`;
                                const refreshRes = await app.apiRequest(refreshUrl);
                                if (refreshRes.ok) {
                                    const refreshed = await refreshRes.json();
                                    if (Array.isArray(refreshed)) {
                                        this.loadedAssemblies = refreshed.filter(a => a.status !== 'cancelado' && a.status !== 'parcial');
                                        const refreshedEventAssemblies = this.eventId
                                            ? this.loadedAssemblies.filter(a => a.event_id && String(a.event_id) === String(this.eventId))
                                            : this.loadedAssemblies.filter(a => a.event_name && a.event_name.trim().toLowerCase() === normalizedTargetName);
                                        foiMontada = checkLabelInAssemblies(refreshedEventAssemblies);
                                    }
                                }
                            } catch (e) {
                                console.warn('Falha ao reconsultar montagens:', e);
                            }
                            if (!this.isScanning) return;
                            if (foiMontada && this.scannedLabels.some(l => String(l.id) === String(matchedLabel.id))) {
                                continue;
                            }
                        }

                        if (!foiMontada) {
                            if (rawCodes.length === 1) {
                                this.playErrorBeep();
                                this.showErrorPopup(`A etiqueta #${this._esc(matchedLabel.id)} NÃO consta como montada para o evento "${this._esc(this.eventName)}". Verifique se é a etiqueta correta.`);
                            }
                        } else {
                            const scannedCopy = { ...matchedLabel, scanned_at: new Date(), scannedByQR: isQRScan };
                            this.scannedLabels.unshift(scannedCopy);
                            this.totalValue += dashboard.getLabelValue(scannedCopy.note_type);
                            this.showBlockPopup(scannedCopy);
                            this.playBeep();
                            this.updateTable();
                        }
                    } else {
                        if (rawCodes.length === 1) {
                            this.playErrorBeep();
                            this.showErrorPopup(`Etiqueta não encontrada na base de dados: ${this._esc(code)}`);
                        }
                    }
            } catch (error) {
                console.error('Erro ao processar leitura do código:', code, error);
            }
        }
    },

    // Síntese de voz assíncrona (não bloqueia a pintura do popup na thread principal)
    speak(texto) {
        setTimeout(() => {
            try {
                if (!window.speechSynthesis) return;

                // Cancelar fala anterior se ainda estiver falando
                window.speechSynthesis.cancel();

                const utterance = new SpeechSynthesisUtterance(texto);
                utterance.lang = 'pt-BR';
                utterance.rate = 1.2; // um pouco mais rápido para não atrasar
                utterance.pitch = 1.0;
                utterance.volume = 1.0;

                if (!this._ptVoice) {
                    const voices = window.speechSynthesis.getVoices();
                    if (voices && voices.length > 0) {
                        this._ptVoice = voices.find(v => v.lang && v.lang.startsWith('pt')) || null;
                    }
                }
                if (this._ptVoice) utterance.voice = this._ptVoice;

                window.speechSynthesis.speak(utterance);
            } catch (e) {
                console.error('Erro na síntese de voz:', e);
            }
        }, 0);
    },

    showBlockPopup(matchedLabel) {
        const noteType = matchedLabel.note_type || 'Desconhecido';
        const code = matchedLabel.code || matchedLabel.id || '';
        
        let bgColor = '#3498db'; // Default blue
        const t = noteType.toLowerCase();
        if (t.includes('200')) bgColor = '#7f8c8d';
        else if (t.includes('100')) bgColor = '#3498db';
        else if (t.includes('50')) bgColor = '#2ecc71';
        else if (t.includes('20')) bgColor = '#f39c12';
        else if (t.includes('10')) bgColor = '#c0392b';
        else if (t.includes('5')) bgColor = '#8e44ad';
        else if (t.includes('2')) bgColor = '#2c3e50';
        else if (t.includes('moeda') || t.includes('miuda')) bgColor = '#f1c40f';
        else if (t.includes('bloco') || t.includes('bloquinho')) bgColor = '#e67e22';

        const countAtual = this.scannedLabels.filter(l => (l.note_type || '').toLowerCase() === t).length;
        const countFormatted = countAtual.toString().padStart(2, '0');

        let container = document.getElementById('scan-toast-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'scan-toast-container';
            container.style.position = 'fixed';
            container.style.bottom = '20px';
            container.style.right = '20px';
            container.style.display = 'flex';
            container.style.flexDirection = 'column'; // Recentes por ultimo (embaixo)
            container.style.gap = '10px';
            container.style.zIndex = '9999';
            container.style.alignItems = 'flex-end';
            container.style.maxHeight = '90vh';
            container.style.overflow = 'hidden';
            container.style.padding = '10px 0';
            document.body.appendChild(container);
        }

        const popup = document.createElement('div');
        popup.innerHTML = `
            <div style="font-size: 0.8rem; opacity: 0.9; margin-bottom: 2px;">#${code}</div>
            Você adicionou <strong>${noteType}</strong>
            <div style="font-size: 2rem; text-align: center; margin-top: 5px; line-height: 1;">${countFormatted}</div>
        `;
        
        popup.style.backgroundColor = bgColor;
        popup.style.color = '#fff';
        popup.style.padding = '12px 20px';
        popup.style.borderRadius = '8px';
        popup.style.boxShadow = '0 4px 12px rgba(0,0,0,0.3)';
        popup.style.fontWeight = 'bold';
        popup.style.transition = 'all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
        popup.style.opacity = '0';
        popup.style.transform = 'translateY(50px) scale(0.9)'; // Slide de baixo
        popup.style.transformOrigin = 'bottom right';
        
        container.appendChild(popup);
        
        // Forçar reflow para ativar a transição imediatamente antes da fala
        void popup.offsetWidth;
        
        popup.style.opacity = '1';
        popup.style.transform = 'translateY(0) scale(1)';

        // Falar o tipo de forma não-bloqueante
        this.speak(noteType);
        
        setTimeout(() => {
            popup.style.opacity = '0';
            popup.style.transform = 'translateY(-20px) scale(0.9)';
            popup.style.marginBottom = `-${popup.offsetHeight}px`; // Encolhe o espaco para o toast de cima descer suave
            setTimeout(() => {
                if (popup.parentNode) popup.parentNode.removeChild(popup);
            }, 400);
        }, 10000); // 10s as recently updated
    },

    _getAudioContext() {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return null;
        if (!this._audioCtx || this._audioCtx.state === 'closed') {
            this._audioCtx = new AudioContext();
        }
        if (this._audioCtx.state === 'suspended') {
            this._audioCtx.resume().catch(() => {});
        }
        return this._audioCtx;
    },

    playBeep() {
        try {
            const ctx = this._getAudioContext();
            if (!ctx) return;
            const osc = ctx.createOscillator();
            const gainNode = ctx.createGain();
            
            osc.type = 'sine';
            osc.frequency.setValueAtTime(800, ctx.currentTime);
            
            gainNode.gain.setValueAtTime(0.1, ctx.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
            
            osc.connect(gainNode);
            gainNode.connect(ctx.destination);
            
            osc.start();
            osc.stop(ctx.currentTime + 0.1);
        } catch (e) {
            // fallback silencioso
        }
    },

    playWarningBeep() {
        try {
            const ctx = this._getAudioContext();
            if (!ctx) return;
            
            const playTone = (time, freq, duration, type = 'triangle') => {
                const osc = ctx.createOscillator();
                const gainNode = ctx.createGain();
                osc.type = type;
                osc.frequency.setValueAtTime(freq, time);
                
                gainNode.gain.setValueAtTime(0.2, time);
                gainNode.gain.exponentialRampToValueAtTime(0.001, time + duration);
                
                osc.connect(gainNode);
                gainNode.connect(ctx.destination);
                
                osc.start(time);
                osc.stop(time + duration);
            };

            const now = ctx.currentTime;
            // Som suave duplo descendente (tipo "uh-oh") - claramente diferente do erro grave
            playTone(now, 600, 0.12);
            playTone(now + 0.15, 400, 0.2);
        } catch (e) {
            // fallback
        }
    },

    playErrorBeep() {
        try {
            const ctx = this._getAudioContext();
            if (!ctx) return;
            
            const playTone = (time, freq, duration) => {
                const osc = ctx.createOscillator();
                const gainNode = ctx.createGain();
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(freq, time);
                
                gainNode.gain.setValueAtTime(0.15, time);
                gainNode.gain.exponentialRampToValueAtTime(0.001, time + duration);
                
                osc.connect(gainNode);
                gainNode.connect(ctx.destination);
                
                osc.start(time);
                osc.stop(time + duration);
            };

            const now = ctx.currentTime;
            playTone(now, 150, 0.15);
            playTone(now + 0.2, 120, 0.25);
        } catch (e) {
            // fallback
        }
    },

    showErrorPopup(message) {
        const existingPopups = document.querySelectorAll('.error-popup-alert');
        existingPopups.forEach(p => p.remove());

        const popup = document.createElement('div');
        popup.className = 'error-popup-alert';
        popup.innerHTML = `<div style="font-size: 1.5rem; margin-bottom: 0.2rem;">❌ Erro</div><span style="font-size: 1.1rem;">${message}</span>`;
        popup.style.position = 'fixed';
        popup.style.top = '-100px';
        popup.style.left = '50%';
        popup.style.transform = 'translateX(-50%)';
        popup.style.backgroundColor = '#e74c3c';
        popup.style.color = '#fff';
        popup.style.padding = '15px 30px';
        popup.style.borderRadius = '12px';
        popup.style.boxShadow = '0 8px 25px rgba(0,0,0,0.4)';
        popup.style.fontWeight = 'bold';
        popup.style.zIndex = '10000';
        popup.style.transition = 'all 0.6s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
        popup.style.textAlign = 'center';
        
        document.body.appendChild(popup);
        
        requestAnimationFrame(() => {
            setTimeout(() => {
                popup.style.top = '40px';
            }, 50);
        });
        
        setTimeout(() => {
            popup.style.top = '-100px';
            setTimeout(() => {
                if (popup.parentNode) popup.parentNode.removeChild(popup);
            }, 600);
        }, 5000);
    },

    removeLabel(id, force = false) {
        const index = this.scannedLabels.findIndex(l => String(l.id) === String(id));
        if (index > -1) {
            const label = this.scannedLabels[index];
            if (label.isLoaded && !label.isLoadedFromCurrentEdit && !force) {
                alert('Esta etiqueta já foi salva em outra desmontagem e não pode ser removida por aqui.');
                return;
            }
            this.totalValue -= dashboard.getLabelValue(label.note_type);
            this.scannedLabels.splice(index, 1);
            this.updateTable();
        }
    },

    reprintLabel(id) {
        const totalEtiquetasSpan = document.getElementById('desmontagemEtiquetasTotal');
        if (totalEtiquetasSpan) {
            totalEtiquetasSpan.textContent = dashboard.formatCurrency(this.totalValue);
        }

        const totalAvulsoSpan = document.getElementById('desmontagemTrocoAvulsoTotal');

        const label = this.scannedLabels.find(l => String(l.id) === String(id));
        if (label) {
            labelEditor.printLabel(label);
        }
    },

    async deleteLabelFromSystem(id) {
        if (!confirm(`Tem certeza que deseja DELETAR a etiqueta #${id} do sistema permanentemente? Essa ação não pode ser desfeita.`)) return;

        const reason = 'Deletada durante a desmontagem';

        try {
            const response = await app.apiRequest(`/api/labels/${id}`, {
                method: 'DELETE',
                body: JSON.stringify({ reason: reason }),
                headers: { 'Content-Type': 'application/json' }
            });

            if (response.ok) {
                utils.showToast(`Etiqueta #${id} deletada com sucesso.`, 'success');
                this.removeLabel(id, true);
            } else {
                const err = await response.json();
                alert(`Erro ao deletar: ${err.error || 'Sem permissão.'}`);
            }
        } catch (error) {
            console.error(error);
            alert('Erro de rede ao tentar deletar etiqueta.');
        }
    },

    getLooseChangeTotal() {
        const sum = this.looseChangeEntries
            .filter(e => !e.isLoaded || e.isLoadedFromCurrentEdit)
            .reduce((sum, e) => sum + (parseFloat(e.value) || 0), 0);
        return Math.round(sum * 100) / 100;
    },

    addLooseChange() {
        const input = document.getElementById('desmontagemTrocoAvulsoInput');
        if (!input) return;
        const value = parseFloat(input.value);
        if (!value || value <= 0) {
            alert('Digite um valor maior que zero.');
            return;
        }
        this.looseChangeEntries.unshift({ id: this._lcNextId++, value: value, isLoaded: false });
        input.value = '';
        input.focus();
        this.renderLooseChangeEntries();
        this.updateTable();
    },

    removeLooseChange(entryId) {
        const idx = this.looseChangeEntries.findIndex(e => e.id === entryId);
        if (idx > -1) {
            const entry = this.looseChangeEntries[idx];
            if (entry.isLoaded && !entry.isLoadedFromCurrentEdit) {
                alert('Este valor já foi salvo em outra desmontagem e não pode ser removido por aqui.');
                return;
            }
            this.looseChangeEntries.splice(idx, 1);
            this.renderLooseChangeEntries();
            this.updateTable();
        }
    },

    renderLooseChangeEntries() {
        const container = document.getElementById('desmontagemLooseChangeList');
        if (!container) return;
        const newEntries = this.looseChangeEntries.filter(e => !e.isLoaded || e.isLoadedFromCurrentEdit);
        if (newEntries.length === 0) {
            container.innerHTML = '';
            return;
        }
        let html = '';
        newEntries.forEach(e => {
            html += `<div style="display: flex; align-items: center; justify-content: center; gap: 0.5rem; padding: 0.25rem 0.4rem; margin-top: 0.3rem; background: var(--bg-card); border-radius: 6px; border-left: 3px solid var(--warning-color); font-size: 0.85rem;">`;
            html += `<span>💰 <strong>${dashboard.formatCurrency(e.value)}</strong></span>`;
            html += `<button class="btn btn-error" style="padding: 0.15rem 0.4rem; font-size: 0.75rem; line-height: 1;" onclick="desmontagem.removeLooseChange(${e.id})" title="Remover">❌</button>`;
            html += `</div>`;
        });
        container.innerHTML = html;

    },


    updateTable() {
        const looseTotal = this.getLooseChangeTotal();
        
        let sessionNewLabelsTotal = 0;
        this.scannedLabels.forEach(l => {
            if (l.isLoaded && !l.isLoadedFromCurrentEdit) {
                // Rótulos de desmontagens anteriores já estão em totalDesmontadoAnterior
            } else {
                sessionNewLabelsTotal += dashboard.getLabelValue(l.note_type);
            }
        });
        
        const currentSessionTotal = sessionNewLabelsTotal + looseTotal;
        
        let projectedFinalTotal = (this.totalDesmontadoAnterior || 0) + currentSessionTotal;
        if (this.editingId) {
            projectedFinalTotal -= (this.editingOriginalValue || 0);
        }

        let montadoTotalValue = 0;
        if (this.eventName && this.loadedAssemblies) {
            const normalizedTargetName = this.eventName.trim().toLowerCase();
            let eventAssemblies;
            if (this.eventId) {
                eventAssemblies = this.loadedAssemblies.filter(a => a.event_id && String(a.event_id) === String(this.eventId) && a.status !== 'cancelado' && a.status !== 'parcial');
            } else {
                eventAssemblies = this.loadedAssemblies.filter(a => a.event_name && a.event_name.trim().toLowerCase() === normalizedTargetName && a.status !== 'cancelado' && a.status !== 'parcial');
            }
            // Respeitar a.total_value como fonte da verdade (sem duplicar loose_change, que já está somado em b.subtotal)
            eventAssemblies.forEach(a => {
                let val = parseFloat(a.total_value) || 0;
                if (!(val > 0)) {
                    try {
                        const bd = a.box_data ? (typeof a.box_data === 'string' ? JSON.parse(a.box_data) : a.box_data) : [];
                        if (Array.isArray(bd) && bd.length > 0) {
                            bd.forEach(b => { val += parseFloat(b.subtotal) || 0; });
                        }
                    } catch(e) { val = 0; }
                }
                montadoTotalValue += val;
            });
        }

        // Arredondar a centavos para comparações de igualdade confiáveis
        projectedFinalTotal = Math.round(projectedFinalTotal * 100) / 100;
        montadoTotalValue = Math.round(montadoTotalValue * 100) / 100;

        document.getElementById('desmontagemCount').textContent = this.scannedLabels.length;
        
        let goalReached = false;
        const desmontagemTotalEl = document.getElementById('desmontagemTotalValue');
        if (desmontagemTotalEl) {
            desmontagemTotalEl.textContent = dashboard.formatCurrency(projectedFinalTotal);
            if (montadoTotalValue > 0) {
                if (projectedFinalTotal < montadoTotalValue) {
                    desmontagemTotalEl.style.color = 'var(--error-color)'; // Vermelho (abaixo)
                } else if (projectedFinalTotal === montadoTotalValue) {
                    desmontagemTotalEl.style.color = 'var(--success-color)'; // Verde (igual)
                } else {
                    desmontagemTotalEl.style.color = 'var(--warning-color)'; // Amarelo (ultrapassou)
                }
                
                // Dispara o prompt se atingir o montado e ainda não tiver perguntado para este valor exato
                if (projectedFinalTotal >= montadoTotalValue && projectedFinalTotal !== this.promptedConclusionTotal) {
                    this.promptedConclusionTotal = projectedFinalTotal;
                    goalReached = true;
                    setTimeout(() => {
                        if (confirm('O valor desmontado atingiu o total financeiro montado!\n\nDeseja concluir a desmontagem agora?')) {
                            this.save(true);
                        }
                    }, 300);
                }
            } else {
                desmontagemTotalEl.style.color = 'var(--text-color)'; // Padrão se não houver montagem
            }
        }

        const montadoTotalEl = document.getElementById('desmontagemMontadoTotal');
        if (montadoTotalEl) {
            montadoTotalEl.textContent = dashboard.formatCurrency(montadoTotalValue);
        }

        const diferencaTotalEl = document.getElementById('desmontagemDiferencaTotal');
        if (diferencaTotalEl) {
            const diffValue = projectedFinalTotal - montadoTotalValue;
            diferencaTotalEl.textContent = dashboard.formatCurrency(diffValue);
            if (montadoTotalValue === 0 && projectedFinalTotal === 0) {
                diferencaTotalEl.style.color = 'var(--text-color)';
            } else if (diffValue < 0) {
                diferencaTotalEl.style.color = 'var(--error-color)'; // Vermelho
            } else if (diffValue > 0) {
                diferencaTotalEl.style.color = 'var(--success-color)'; // Verde
            } else {
                diferencaTotalEl.style.color = 'var(--text-color)'; // Padrão
            }
        }

        const totalEtiquetasSpan = document.getElementById('desmontagemEtiquetasTotal');
        if (totalEtiquetasSpan) {
            totalEtiquetasSpan.textContent = dashboard.formatCurrency(this.totalValue);
        }

        const totalAvulsoSpan = document.getElementById('desmontagemTrocoAvulsoTotal');
        if (totalAvulsoSpan) {
            totalAvulsoSpan.textContent = dashboard.formatCurrency(looseTotal);
            totalAvulsoSpan.style.color = looseTotal > 0 ? 'var(--warning-color)' : 'var(--text-muted)';
        }

        // Resumo por tipo de etiqueta
        const typeSummaryEl = document.getElementById('desmontagemTypeSummary');
        if (typeSummaryEl) {
            const typeCounts = {};
            this.scannedLabels.forEach(l => {
                const type = l.note_type || 'Desconhecido';
                if (!typeCounts[type]) typeCounts[type] = { count: 0, value: 0 };
                typeCounts[type].count++;
                typeCounts[type].value += dashboard.getLabelValue(type);
            });
            const typeEntries = Object.entries(typeCounts).sort((a, b) => b[1].value - a[1].value);
            if (typeEntries.length > 0) {
                const getColor = (t) => {
                    const norm = String(t).toLowerCase();
                    if (norm === '2') return '#3498db';
                    if (norm === '5') return '#9b59b6';
                    if (norm === '10') return '#722f37';
                    if (norm === 'bloco') return '#e67e22';
                    if (norm === 'moedas') return '#f1c40f';
                    if (norm === 'moedas_miudas' || norm === 'moedas miúdas') return '#2ecc71';
                    return 'var(--primary)';
                };
                typeSummaryEl.innerHTML = typeEntries.map(([type, data]) => {
                    const isActive = this.typeFilter === type;
                    const opacity = this.typeFilter && !isActive ? '0.4' : '1';
                    const boxShadow = isActive ? `0 0 0 2px var(--text-primary)` : 'none';
                    return `<span onclick="desmontagem.setTypeFilter('${type}')" style="cursor: pointer; opacity: ${opacity}; box-shadow: ${boxShadow}; background:var(--bg-tertiary);padding:0.2rem 0.6rem;border-radius:4px;border:1px solid var(--border-color);white-space:nowrap;border-left:3px solid ${getColor(type)}; transition: all 0.2s; user-select: none;" title="Filtrar tabela por este tipo">
                        <strong style="color:${getColor(type)};">Tipo ${type}</strong> = ${dashboard.formatCurrency(data.value)} <span style="color:var(--text-muted);">(${data.count})</span>
                    </span>`;
                }).join('');
            } else {
                typeSummaryEl.innerHTML = '';
            }
        }

        const tbody = document.getElementById('desmontagemTableBody');
        
        let filteredLabels = this.scannedLabels;
        
        if (this.typeFilter) {
            filteredLabels = filteredLabels.filter(l => (l.note_type || 'Desconhecido') === this.typeFilter);
        }
        
        const searchInput = document.getElementById('desmontagemSearchLidas');
        if (searchInput && searchInput.value) {
            const searchTerm = searchInput.value.toLowerCase().trim();
            filteredLabels = filteredLabels.filter(l => 
                String(l.id).includes(searchTerm) || 
                String(l.code).toLowerCase().includes(searchTerm) ||
                String(l.note_type).toLowerCase().includes(searchTerm)
            );
        }

        if (filteredLabels.length === 0 && looseTotal === 0 && this.totalPreviousLooseChange === 0) {
            if (this.scannedLabels.length === 0) {
                tbody.innerHTML = `<tr><td colspan="4" class="text-center text-muted">Nenhuma etiqueta lida ainda. Aguardando leitura...</td></tr>`;
            } else {
                tbody.innerHTML = `<tr><td colspan="4" class="text-center text-muted">Nenhuma etiqueta encontrada.</td></tr>`;
            }
            return;
        }

        let html = '';
        filteredLabels.forEach(label => {
            const valor = dashboard.getLabelValue(label.note_type);
            const isReadonly = label.isLoaded && !label.isLoadedFromCurrentEdit;
            const lockIcon = isReadonly ? ' <span title="Já salvo anteriormente" style="opacity: 0.7; vertical-align: middle;"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg></span>' : '';
            
            const scanTimeStr = label.scanned_at 
                ? `<div style="font-size: 0.7rem; color: #888; text-align: right; margin-top: 2px;">⏰ ${utils.formatDateTime(label.scanned_at)}</div>` 
                : (label.isLoaded ? '<div style="font-size: 0.7rem; color: #888; text-align: right; margin-top: 2px;">Salvo ant.</div>' : `<div style="font-size: 0.7rem; color: #888; text-align: right; margin-top: 2px;">⏰ ${utils.formatDateTime(new Date())}</div>`);
            
            const scanIcon = label.scannedByQR === undefined ? '' : 
                (label.scannedByQR 
                    ? '<span style="font-size: 1.1rem; cursor: help;" title="Lido via Leitor/QR">📱</span>' 
                    : '<span style="font-size: 1.1rem; cursor: help;" title="Digitado manualmente">🔢</span>');
            
            let btnHtml = '';
            if (isReadonly) {
                btnHtml = '<button class="btn btn-secondary" style="padding: 0.3rem 0.6rem; font-size: 0.8rem; opacity: 0.5; cursor: not-allowed;" title="Não pode remover etiqueta já salva noutra desmontagem" disabled><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button>';
            } else if (label._isNewManual) {
                btnHtml = `
                    <div style="display: flex; gap: 0.2rem; justify-content: center;">
                        <button class="btn btn-secondary" style="padding: 0.3rem; font-size: 0.8rem;" onclick="desmontagem.reprintLabel('${label.id}')" title="Reimprimir Etiqueta"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg></button>
                        <button class="btn btn-warning" style="padding: 0.3rem; font-size: 0.8rem;" onclick="desmontagem.deleteLabelFromSystem('${label.id}')" title="Deletar permanentemente do Banco"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg></button>
                        <button class="btn btn-error" style="padding: 0.3rem; font-size: 0.8rem;" onclick="desmontagem.removeLabel('${label.id}')" title="Remover desta desmontagem"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button>
                    </div>
                `;
            } else {
                btnHtml = `<button class="btn btn-error" style="padding: 0.3rem 0.6rem; font-size: 0.8rem;" onclick="desmontagem.removeLabel('${label.id}')" title="Remover da lista"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button>`;
            }
                
            html += `
                <tr style="animation: highlight 1s ease-out; ${label.isLoaded ? 'opacity: 0.8; background: var(--bg-surface);' : ''}">
                    <td>
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <div style="display: flex; gap: 0.5rem; align-items: center;">
                                ${scanIcon}<span><strong>#${label.id}</strong>${lockIcon}</span>
                            </div>
                            <div style="display: flex; flex-direction: column; align-items: flex-end;">
                                <small class="text-muted" style="display: flex; align-items: center; text-align: right;">
                                    ${label.code || '-'} ${label.code ? `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="cursor: pointer; margin-left: 4px; color: var(--primary); vertical-align: middle;" onclick="app.copyToClipboard('${label.code}')" title="Copiar código"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>` : ''}
                                </small>
                                ${scanTimeStr}
                            </div>
                        </div>
                    </td>
                    <td><strong>${label.note_type}</strong></td>
                    <td>${dashboard.formatCurrency(valor)}</td>
                    <td style="text-align: center; min-width: 100px;">
                        ${btnHtml}
                    </td>
                </tr>
            `;
        });

        // Linhas de Troco Avulso (novas entradas desta sessão ou editadas)
        if (!this.typeFilter) {
            this.looseChangeEntries.filter(e => !e.isLoaded || e.isLoadedFromCurrentEdit).forEach(entry => {
                html += `
                    <tr style="animation: highlight 1s ease-out; background: rgba(241, 196, 15, 0.08);">
                        <td><strong style="display: inline-flex; align-items: center; gap: 0.2rem;"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color: #f1c40f;"><circle cx="12" cy="12" r="10"></circle><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"></path><line x1="12" y1="18" x2="12" y2="22"></line><line x1="12" y1="2" x2="12" y2="6"></line></svg> Avulso</strong><br><small class="text-muted">Troco avulso manual</small></td>
                        <td><strong>Avulso</strong></td>
                        <td style="color: var(--warning-color); font-weight: bold;">${dashboard.formatCurrency(entry.value)}</td>
                        <td style="text-align: center;">
                            <button class="btn btn-error" style="padding: 0.3rem 0.6rem; font-size: 0.8rem;" onclick="desmontagem.removeLooseChange(${entry.id})" title="Remover"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button>
                        </td>
                    </tr>
                `;
            });
        }

        // Troco Avulso Anterior (de desmontagens já salvas)
        if (!this.typeFilter && this.totalPreviousLooseChange > 0) {
            html += `
                <tr style="opacity: 0.8; background: var(--bg-surface);">
                    <td><strong>Troco Avulso</strong> <span title="Já salvo anteriormente" style="vertical-align: middle; color: var(--text-muted);"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg></span><br><small class="text-muted">Valor de desmontagens anteriores</small></td>
                    <td><strong>Avulso</strong></td>
                    <td>${dashboard.formatCurrency(this.totalPreviousLooseChange)}</td>
                    <td style="text-align: center;">
                        <button class="btn btn-secondary" style="padding: 0.3rem 0.6rem; font-size: 0.8rem; opacity: 0.5; cursor: not-allowed;" title="Não pode remover valor já salvo" disabled><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button>
                    </td>
                </tr>
            `;
        }

        tbody.innerHTML = html;
    },
    // Abre o modal de criação de etiqueta com evento pré-preenchido
    novaEtiqueta() {
        // Pré-preencher o evento no labelEditor
        labelEditor.lastEventName = this.eventName;
        labelEditor.lastEventId = this.eventId;
        labelEditor.openModal(null, 'desmontagem');

        // Após abrir, forçar o checkbox e campo de evento
        setTimeout(() => {
            const checkbox = document.getElementById('isFirstDesmontagem');
            if (checkbox) {
                checkbox.checked = true;
                labelEditor.toggleEventName(true);
                document.getElementById('eventName').value = this.eventName;
            }
        }, 100);
    },

    async save(isTotal = false) {
        // Evitar duplo envio (clique duplo, prompt automático de conclusão + botão, etc.)
        if (this._saving) return;
        this.updateActiveManagers();
        const loose_change = this.getLooseChangeTotal();
        const labelsToSave = this.scannedLabels.filter(l => !l.isLoaded || l.isLoadedFromCurrentEdit);
        
        if (labelsToSave.length === 0 && loose_change === 0 && !isTotal) {
            alert('Não há etiquetas ou Troco Avulso para salvar nesta desmontagem parcial.');
            return;
        }
        this._saving = true;

        const newTotalValue = Math.round((labelsToSave.reduce((sum, l) => {
            return sum + dashboard.getLabelValue(l.note_type);
        }, 0) + loose_change) * 100) / 100;

        let totalMontado = 0;
        let totalDesmontadoAnterior = 0;
        let projectedFinalTotal = newTotalValue;
        let hasBreakage = false;
        let falta = 0;
        let justification = null;
        let conclusionData = null;

        if (isTotal) {
            try {
                const res = await app.apiRequest(`/api/fluxo`);
                if (res.ok) {
                    const fluxo = await res.json();
                    let evt = null;
                    if (this.eventId) {
                        evt = fluxo.find(e => e.event_id && String(e.event_id) === String(this.eventId));
                    } else {
                        evt = fluxo.find(e => e.event_name && e.event_name.trim().toLowerCase() === this.eventName.trim().toLowerCase());
                    }
                    if (evt) {
                        totalMontado = parseFloat(evt.total_montado) || 0;
                        totalDesmontadoAnterior = parseFloat(evt.total_desmontado) || 0;
                        if ((!this.activeManagerIds || this.activeManagerIds.length === 0) && evt.manager_ids) {
                            this.activeManagerIds = evt.manager_ids.map(id => String(id));
                        }
                    }
                }
            } catch(e) {}

            projectedFinalTotal = totalDesmontadoAnterior;
            if (this.editingId) {
                projectedFinalTotal = projectedFinalTotal - (this.editingOriginalValue || 0) + newTotalValue;
            } else {
                projectedFinalTotal += newTotalValue;
            }

            const roundedMontado = Math.round(totalMontado * 100);
            const roundedDesmontado = Math.round(projectedFinalTotal * 100);

            if (roundedMontado > 0 && roundedDesmontado < roundedMontado) {
                hasBreakage = true;
                falta = (roundedMontado - roundedDesmontado) / 100;
            } else if (roundedMontado > 0 && roundedDesmontado > roundedMontado) {
                hasBreakage = true;
                falta = -((roundedDesmontado - roundedMontado) / 100); // negativo = sobra
            }

            conclusionData = await this._showConclusionModal(hasBreakage, falta, totalMontado, projectedFinalTotal);
            
            if (conclusionData === null) {
                // Usuário cancelou o modal
                this._saving = false;
                return;
            }
            
            this.activeManagerIds = conclusionData.selectedManagerIds;
            justification = conclusionData.justification;
        }

        try {
            const btns = document.querySelectorAll('button[onclick^="desmontagem.save"]');
            btns.forEach(btn => {
                btn.disabled = true;
                btn.dataset.originalHtml = btn.innerHTML;
                btn.innerHTML = 'Salvando...';
            });

            const payload = {
                event_name: this.eventName,
                event_id: this.eventId,
                total_value: newTotalValue,
                loose_change: loose_change,
                scanned_labels: labelsToSave,
                justification: justification ? justification.trim() : null,
                is_total: isTotal,
                manager_ids: this.activeManagerIds || [],
                breakage_value: hasBreakage ? falta : null,
                within_tolerance: hasBreakage ? (conclusionData && conclusionData.withinTolerance) : null,
                is_team_payment: hasBreakage && falta > 0 ? Boolean(conclusionData && conclusionData.isTeamPayment) : false,
                is_negative_closing: hasBreakage && falta > 0 ? Boolean(conclusionData && conclusionData.isNegativeClosing) : false
            };

            const url = this.editingId ? `/api/disassemblies/${this.editingId}` : '/api/disassemblies';
            const method = this.editingId ? 'PUT' : 'POST';
            const response = await app.apiRequest(url, {
                method: method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (response.ok) {
                // Imprimir etiqueta de subtotal
                if (isTotal) {
                    // this.printSubtotalLabel(this.eventName, projectedFinalTotal);
                } else {
                    // this.printSubtotalLabel(this.eventName, newTotalValue);
                }

                alert(isTotal ? 'Desmontagem concluída com sucesso!' : 'Desmontagem parcial salva com sucesso!');
                this._cleanup(); // Finaliza sem pedir confirmação novamente
            } else {
                const data = await response.json();
                alert(data.error || 'Erro ao salvar desmontagem');
                const btns = document.querySelectorAll('button[onclick^="desmontagem.save"]'); btns.forEach(b => { b.disabled = false; b.innerHTML = b.dataset.originalHtml || 'Tentar Novamente'; });
            }
        } catch (error) {
            console.error('Erro ao salvar:', error);
            alert('Falha: ' + (error.message || 'Erro de comunicação.'));
            
            const btns = document.querySelectorAll('button[onclick^="desmontagem.save"]'); btns.forEach(b => { b.disabled = false; b.innerHTML = b.dataset.originalHtml || 'Tentar Novamente'; });
        } finally {
            this._saving = false;
        }
    },

    printSubtotalLabel(eventName, subtotal) {
        const printWindow = window.open('', '', 'width=600,height=400');
        if (!printWindow) {
            console.warn('Popup blocked. Please allow popups for this site.');
            return;
        }

        printWindow.document.write('<html><body><h2>Gerando etiqueta de subtotal, aguarde...</h2></body></html>');

        const mmToPx = mm => Math.round(mm * 96 / 25.4);
        const widthPx = mmToPx(57);
        const heightPx = mmToPx(57);
        
        const canvas = document.createElement('canvas');
        canvas.width = widthPx;
        canvas.height = heightPx;
        const ctx = canvas.getContext('2d');

        // Fundo Branco
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, widthPx, heightPx);
        
        ctx.fillStyle = '#000000';
        ctx.textBaseline = 'middle';

        // Nome do Evento (Topo, centralizado)
        ctx.textAlign = 'center';
        let fontSize = 22;
        ctx.font = `bold ${fontSize}px Arial`;
        let evtName = eventName || "Evento Não Definido";
        
        // Encurtar nome do evento se for muito longo
        if (ctx.measureText(evtName).width > widthPx - 10) {
            fontSize = 16;
            ctx.font = `bold ${fontSize}px Arial`;
            if (ctx.measureText(evtName).width > widthPx - 10) {
                evtName = evtName.substring(0, 18) + "...";
            }
        }
        ctx.fillText(evtName, widthPx / 2, heightPx * 0.15);

        // Valor em destaque (centro, grande)
        ctx.textAlign = 'center';
        const valueText = dashboard.formatCurrency(subtotal);
        let valueFontSize = 42;
        ctx.font = `bold ${valueFontSize}px Arial`;
        // Ajustar tamanho se o valor for muito largo
        if (ctx.measureText(valueText).width > widthPx - 16) {
            valueFontSize = 34;
            ctx.font = `bold ${valueFontSize}px Arial`;
        }
        ctx.fillText(valueText, widthPx / 2, heightPx * 0.50);

        // Data e Hora (Canto inferior esquerdo) removed as requested

        // TROCO (Canto inferior direito, menor)
        ctx.textAlign = 'right';
        ctx.font = 'bold 24px Arial';
        ctx.fillStyle = '#000000';
        ctx.fillText("TROCO", widthPx - 8, heightPx * 0.90);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.6);

        printWindow.document.open();
        printWindow.document.write(`
            <html>
                <head>
                    <title>Imprimir Etiqueta de Troco</title>
                    <style>
                        body { display: flex; flex-direction: column; justify-content: flex-start; align-items: center; margin: 0; background-color: #f0f0f0; }
                        img { border: 1px solid #ccc; max-width: 100%; box-shadow: 0 4px 6px rgba(0,0,0,0.1); width: 57mm; height: 57mm; }
                        @media print { 
                            @page { margin: 0; }
                            body { display: block; background: none; margin: 0; padding: 0; gap: 0; }
                            img { border: none; box-shadow: none; margin: 0; padding: 0; max-width: none; display: block; width: 57mm; height: 57mm; }
                        }
                    </style>
                </head>
                <body>
                    <img src="${dataUrl}" />
                    <script>
                        window.onload = function() {
                            setTimeout(function() {
                                window.print();
                            }, 500);
                        };
                        
                        window.onafterprint = function() {
                            window.close();
                        };
                    </script>
                </body>
            </html>
        `);
        printWindow.document.close();
    },
    
        async editDisassembly(id, options = {}) {
        if (String(id).startsWith('pendente_')) {
            if (this.historyData) {
                const pendingRow = this.historyData.find(x => String(x.id) === String(id));
                if (pendingRow) {
                    return this.startSpecific(pendingRow.event_name, pendingRow.event_id || '', options);
                }
            }
            return alert("Erro: Montagem pendente não encontrada na memória.");
        }
        
        app.showLoading('Carregando desmontagem...');
        try {
            let d = options.preloadedRecord || null;
            if (!d) {
                const response = await app.apiRequest('/api/disassemblies');
                if (!response.ok) throw new Error('Erro ao buscar histórico');
                const data = await response.json();
                d = data.find(x => String(x.id) === String(id));
            }
            
            if (d) {
                this.returnToView = options.returnToView || null;
                this._updateCancelButtonLabel();
                this.editingId = d.id || id;
                this.eventName = d.event_name;
                this.eventId = d.event_id || null;
                this.editingOriginalValue = parseFloat(d.total_value) || 0;
                this.editingTeamPayment = Boolean(d.is_team_payment == 1 || d.is_team_payment === true || (d.justification && String(d.justification).includes('Pagamento Equipe')));
                this.editingNegativeClosing = Boolean(d.is_negative_closing == 1 || d.is_negative_closing === true || (d.justification && String(d.justification).includes('Fechamento Negativo')));
                this.editingUnjustifiedSurplus = Boolean(d.justification && /sobra n[aã]o justificada/i.test(String(d.justification)));
                
                this.totalDesmontadoAnterior = 0;
                let evtInfo = null;
                try {
                    const res = await app.apiRequest(`/api/fluxo`);
                    if (res.ok) {
                        this.fluxoData = await res.json();
                        evtInfo = this.fluxoData.find(e => 
                            (e.event_id && String(e.event_id) === String(this.eventId)) || 
                            (e.event_name && e.event_name.trim().toLowerCase() === String(this.eventName).trim().toLowerCase())
                        );
                        if (evtInfo) {
                            this.totalDesmontadoAnterior = parseFloat(evtInfo.total_desmontado) || 0;
                        }
                    }
                } catch (e) {
                    console.error('Erro ao carregar dados do fluxo na edição:', e);
                }
                
                try {
                    // Usar scanned_labels_data (enriquecido pela API com note_type e code)
                    // em vez de parsear scanned_labels cru (que pode conter apenas IDs simples)
                    const enrichedData = d.scanned_labels_data || [];
                    const parsed = d.scanned_labels ? JSON.parse(d.scanned_labels) : [];
                    const allLabels = dashboard.data || [];
                    this.totalValue = 0;
                    this.totalPreviousLooseChange = 0;

                    if (enrichedData.length > 0) {
                        // Usar dados enriquecidos da API (preferido)
                        this.scannedLabels = enrichedData.map(lbl => ({
                            id: lbl.id,
                            code: lbl.code || '-',
                            note_type: lbl.note_type || 'Desconhecido',
                            scanned_at: lbl.scanned_at || d.created_at,
                            isLoaded: true,
                            isLoadedFromCurrentEdit: true
                        }));
                    } else {
                        // Fallback: parsear labels crus e tentar enriquecer via dashboard.data
                        this.scannedLabels = parsed.map(lbl => {
                            let loadedLabel = typeof lbl === 'object' && lbl !== null ? { ...lbl, isLoaded: true, isLoadedFromCurrentEdit: true, scanned_at: lbl.scanned_at || d.created_at } : { id: lbl, isLoaded: true, isLoadedFromCurrentEdit: true, scanned_at: d.created_at };
                            if (!loadedLabel.note_type) {
                                const found = allLabels.find(x => String(x.id) === String(loadedLabel.id));
                                if (found) {
                                    loadedLabel.note_type = found.note_type;
                                    loadedLabel.code = loadedLabel.code || found.code;
                                }
                            }
                            return loadedLabel;
                        });
                    }

                    this.totalValue = this.scannedLabels.reduce((sum, l) => sum + dashboard.getLabelValue(l.note_type), 0);
                } catch(e) {
                    console.error("Erro ao parsear etiquetas para edição", e);
                    this.scannedLabels = [];
                    this.totalValue = 0;
                }

                // Carregar troco avulso
                const savedLooseChange = parseFloat(d.loose_change) || 0;
                this.looseChangeEntries = [];
                this._lcNextId = 1;
                if (savedLooseChange > 0) {
                    this.looseChangeEntries.push({ id: this._lcNextId++, value: savedLooseChange, isLoaded: true, isLoadedFromCurrentEdit: true });
                }
                this.renderLooseChangeEntries();

                // Transition UI
                document.getElementById('btnStartDesmontagem').classList.add('hidden');
                document.getElementById('desmontagemContent').classList.remove('hidden');
                document.getElementById('desmontagemActiveHeader').classList.remove('hidden');
                const historyContainer = document.getElementById('desmontagemHistoryContainer');
                if (historyContainer) historyContainer.classList.add('hidden');
                document.getElementById('desmontagemEventName').textContent = this.eventName;
                
                // Carregar gerentes salvos (suportando string JSON ou array, com fallback para a montagem do evento)
                let parsedMgrIds = [];
                if (Array.isArray(d.manager_ids)) {
                    parsedMgrIds = d.manager_ids.map(mId => String(mId));
                } else if (typeof d.manager_ids === 'string' && d.manager_ids.trim()) {
                    try {
                        const arr = JSON.parse(d.manager_ids);
                        if (Array.isArray(arr)) parsedMgrIds = arr.map(mId => String(mId));
                    } catch (e) {}
                }
                if (parsedMgrIds.length === 0 && evtInfo && Array.isArray(evtInfo.manager_ids)) {
                    parsedMgrIds = evtInfo.manager_ids.map(mId => String(mId));
                }
                this.activeManagerIds = parsedMgrIds;
                this.populateManagersSelect('desmontagemActiveManagers', this.activeManagerIds);

                await this.loadAssembliesAndInitScanner();

                utils.showToast('Desmontagem carregada para edição', 'info');
                
                // Rolar para o topo
                window.scrollTo({ top: 0, behavior: 'smooth' });
            } else {
                this.returnToView = null;
                this._updateCancelButtonLabel();
                app.hideLoading();
                alert("Desmontagem não encontrada na base de dados.");
            }
        } catch (error) {
            this.returnToView = null;
            this._updateCancelButtonLabel();
            app.hideLoading();
            alert('Erro ao carregar desmontagem: ' + error.message);
            console.error('Erro ao editar desmontagem:', error);
            utils.showToast('Erro ao carregar desmontagem', 'error');
        }
    },
    
    async forceComplete(id) {
        if (!confirm('Deseja forçar a conclusão desta desmontagem legado? Apenas as etiquetas lidas constarão no histórico e as pendentes serão consumidas.')) return;

        try {
            app.showLoading('Concluindo...');
            const res = await app.apiRequest(`/api/disassemblies/${id}/complete`, {
                method: 'PATCH'
            });

            if (res.ok) {
                utils.showToast('Desmontagem concluída com sucesso!');
                this.loadHistory();
            } else {
                const data = await res.json();
                alert(data.error || 'Erro ao forçar conclusão.');
            }
        } catch (e) {
            console.error(e);
            alert('Erro de conexão ao forçar conclusão.');
        } finally {
            app.hideLoading();
        }
    },

    async deleteDisassembly(id) {
        if (!confirm('Deseja realmente excluir esta desmontagem? O fluxo e os totais serão revertidos.')) return;

        try {
            const response = await app.apiRequest(`/api/disassemblies/${id}`, { method: 'DELETE' });
            if (response.ok) {
                alert('Desmontagem excluída com sucesso.');
                this.loadHistory();
            } else {
                const data = await response.json();
                alert(data.error || 'Erro ao excluir desmontagem.');
            }
        } catch (error) {
            console.error('Erro ao excluir:', error);
            alert('Falha: ' + (error.message || 'Erro de comunicação.'));
        }
    },

    openSearchModal() {
        const modal = document.getElementById('desmontagemSearchModal');
        const input = document.getElementById('desmontagemSearchInput');
        if (modal && input) {
            input.value = '';
            modal.style.display = 'flex';
            this.filterSearchList();
            setTimeout(() => input.focus(), 100);
        }
    },

    filterSearchList() {
        const input = document.getElementById('desmontagemSearchInput');
        const tbody = document.getElementById('desmontagemSearchTableBody');
        if (!input || !tbody) return;

        const query = input.value.toLowerCase().trim();
        let html = '';

        const labels = this.scannedLabels || [];
        const sortedLabels = [...labels].reverse();

        for (const lbl of sortedLabels) {
            const shortId = String(lbl.id).split('-')[0];
            
            let typeStr = lbl.type || lbl.note_type || '-';
            if (lbl.type === 'bloco') typeStr = '📦 Bloco R$ 250';
            else if (lbl.type === 'avulso') {
                const val = parseFloat(lbl.original_value || lbl.value || 0);
                typeStr = `💰 Avulso R$ ${val.toFixed(2)}`;
            }
            
            const dataLida = lbl.scanned_at ? new Date(lbl.scanned_at).toLocaleString('pt-BR') : '-';

            if (query === '' || String(lbl.id).toLowerCase().includes(query) || shortId.includes(query) || String(lbl.code || '').toLowerCase().includes(query)) {
                html += `
                    <tr>
                        <td style="padding: 0.5rem; border-bottom: 1px solid var(--border-color);">${shortId}</td>
                        <td style="padding: 0.5rem; border-bottom: 1px solid var(--border-color);">${typeStr}</td>
                        <td style="padding: 0.5rem; border-bottom: 1px solid var(--border-color);">${dataLida}</td>
                    </tr>
                `;
            }
        }

        if (html === '') {
            html = `<tr><td colspan="3" style="text-align:center; padding:1rem; color:var(--text-muted);">Nenhuma etiqueta encontrada.</td></tr>`;
        }
        
        tbody.innerHTML = html;
    }
};
