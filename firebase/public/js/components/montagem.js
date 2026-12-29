const montagem = {
    eventId: null,
    eventName: '',
    totalValue: 0,
    scannedLabels: [],
    isScanning: false,

    boxCount: 0,
    editingId: null,
    looseChangeEntries: [],
    _lcNextId: 1,

    historyData: [],
    statusFilter: null,
    expandedAssemblies: new Set(),
    assemblyBoxFilter: {},
    assemblyTypeFilter: {},  // { assemblyId: typeKey or null }
    _labelSearchTerms: {},   // { assemblyId: searchTerm }
    initialized: false,
    photosCache: {},  // { assemblyId: [photos] }
    labelsCache: null, // Cache para acelerar a leitura (0ms delay)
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
            .catch(e => console.error('Erro no prefetch de etiquetas para montagem:', e))
            .finally(() => {
                this._prefetchPromise = null;
            });
        return this._prefetchPromise;
    },

    init() {
        if (this.isScanning) {
            setTimeout(() => {
                const header = document.getElementById('montagemActiveHeader');
                if (header) {
                    header.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
            }, 100);
            return; // Já está na tela de escaneamento, não precisa carregar o histórico
        }

        // Fazer prefetch completo das etiquetas em background para zerar a latência do scanner (0ms O(1))
        this._prefetchLabels();

        if (!this.initialized) {
            this.initialized = true;
            return this.applyPresetFilter();
        } else {
            return this.loadAssemblies();
        }
    },

    applyPresetFilter() {
        const preset = document.getElementById('montagemFilterPreset').value;
        const startDateEl = document.getElementById('montagemFilterStartDate');
        const endDateEl = document.getElementById('montagemFilterEndDate');
        
        const today = new Date();
        const year = today.getFullYear();
        const month = String(today.getMonth() + 1).padStart(2, '0');
        
        if (preset === 'todos') {
            startDateEl.value = '';
            endDateEl.value = '';
        } else if (preset === 'mes') {
            startDateEl.value = `${year}-${month}-01`;
            endDateEl.value = `${year}-${month}-${new Date(year, today.getMonth() + 1, 0).getDate()}`;
        } else if (preset === 'semana_atual') {
            const dayOfWeek = today.getDay();
            const jsDay = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
            const firstDayOfWeek = new Date(today);
            firstDayOfWeek.setDate(today.getDate() - jsDay);
            const lastDayOfWeek = new Date(firstDayOfWeek);
            lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 6);
            
            startDateEl.value = `${firstDayOfWeek.getFullYear()}-${String(firstDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(firstDayOfWeek.getDate()).padStart(2, '0')}`;
            endDateEl.value = `${lastDayOfWeek.getFullYear()}-${String(lastDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(lastDayOfWeek.getDate()).padStart(2, '0')}`;
        } else if (preset === 'semana_passada') {
            const dayOfWeek = today.getDay();
            const jsDay = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
            const firstDayOfWeek = new Date(today);
            firstDayOfWeek.setDate(today.getDate() - jsDay - 7);
            const lastDayOfWeek = new Date(firstDayOfWeek);
            lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 6);
            
            startDateEl.value = `${firstDayOfWeek.getFullYear()}-${String(firstDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(firstDayOfWeek.getDate()).padStart(2, '0')}`;
            endDateEl.value = `${lastDayOfWeek.getFullYear()}-${String(lastDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(lastDayOfWeek.getDate()).padStart(2, '0')}`;
        } else if (preset === 'semana') {
            // Semana de quarta a quarta
            // Semana atual (Quarta a Terça)
            const dayOfWeek = today.getDay(); // 0-6
            const diffToWednesday = (dayOfWeek + 7 - 3) % 7;
            const firstDayOfWeek = new Date(today);
            firstDayOfWeek.setDate(today.getDate() - diffToWednesday);
            const lastDayOfWeek = new Date(firstDayOfWeek);
            lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 6);
            
            startDateEl.value = `${firstDayOfWeek.getFullYear()}-${String(firstDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(firstDayOfWeek.getDate()).padStart(2, '0')}`;
            endDateEl.value = `${lastDayOfWeek.getFullYear()}-${String(lastDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(lastDayOfWeek.getDate()).padStart(2, '0')}`;
        }
        
        return this.loadAssemblies();
    },

    async loadAssemblies() {
        const tbody = document.getElementById('montagemHistoryTableBody');
        if (tbody) tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; padding: 2rem;"><div style="display: inline-block; width: 24px; height: 24px; border: 3px solid var(--border-color); border-top-color: var(--primary); border-radius: 50%; animation: spin 0.8s linear infinite;"></div><br><span style="color: var(--text-muted); font-size: 0.9rem;">Carregando montagens...</span></td></tr>';
        try {
            let url = '/api/assemblies?';
            const params = new URLSearchParams();
            
            const startDate = document.getElementById('montagemFilterStartDate');
            const endDate = document.getElementById('montagemFilterEndDate');
            
            if (startDate && startDate.value) params.append('start_date', startDate.value);
            if (endDate && endDate.value) params.append('end_date', endDate.value);

            const response = await app.apiRequest(url + params.toString());
            if (response.ok) {
                this.historyData = await response.json();
                this._populateEventFilter();
                this.renderAssemblies();
            } else {
                const errText = await response.text();
                console.error("Erro na API de assemblies:", errText);
                if (tbody) tbody.innerHTML = `<tr><td colspan="9" style="text-align: center; color: red;">Erro ao carregar montagens: ${app.escapeHtml(errText)}</td></tr>`;
            }
        } catch (error) {
            console.error('Erro ao buscar historico de montagens:', error);
            const tbody = document.getElementById('montagemHistoryTableBody');
            if (tbody) tbody.innerHTML = `<tr><td colspan="9" style="text-align: center; color: red;">Falha de conexão: ${error.message}</td></tr>`;
        }
    },

    _populateEventFilter() {
        const select = document.getElementById('montagemFilterEvent');
        if (!select) return;
        const previousValue = select.value;
        
        const uniqueEvents = new Map();
        (this.historyData || []).forEach(a => {
            if (!a.event_name) return;
            const key = a.event_id || a.event_name;
            if (!uniqueEvents.has(key)) {
                uniqueEvents.set(key, { key: key, name: a.event_name });
            }
        });
        const events = Array.from(uniqueEvents.values()).sort((a, b) => a.name.localeCompare(b.name));
        
        const listId = select.getAttribute('list');
        if (listId) {
            const datalist = document.getElementById(listId);
            if (datalist) datalist.innerHTML = events.map(e => `<option value="${e.name}">`).join('');
        } else {
            select.innerHTML = '<option value="">Todos os Eventos</option>' + events.map(e => `<option value="${e.key}">${e.name}</option>`).join('');
            if (previousValue && events.some(e => e.key === previousValue || e.name === previousValue)) {
                select.value = previousValue;
            }
        }
    },

    _isMobile() {
        const ua = navigator.userAgent || '';
        if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)) return true;
        if (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return true;
        if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches && Math.min(window.screen?.width || 9999, window.innerWidth || 9999) <= 1024) return true;
        return window.innerWidth <= 800;
    },

    async toggleAssemblyExpand(e, id) {
        if (e && e.target && e.target.closest('button')) return; // Ignore if clicked on a button inside row
        id = String(id);
        
        const a = this.historyData.find(x => String(x.id) === String(id));
        const isConcluded = a && (a.status === 'concluido' || a.status === 'desmontado');

        // Na versão mobile (celular/tablet), o primeiro toque no troco abre a câmera diretamente
        if (this._isMobile()) {
            return this.openPhotoUpload(id);
        }

        // Se o troco ainda não recebeu nenhuma etiqueta, clicar abre direto para montagem, exceto se concluído
        if (a && !isConcluded) {
            try {
                const labelIds = a.scanned_labels ? JSON.parse(a.scanned_labels) : [];
                if (labelIds.length === 0) {
                    return this.editAssembly(id);
                }
            } catch(err) {}
        }

        // Caso contrário, abre os detalhes delegando para a função correta
        return this.expandAssemblyDetails(id);
    },

    // Expand direto sem redirect mobile (botão dedicado "Ver Detalhes")
    async expandAssemblyDetails(id) {
        id = String(id);
        if (this.expandedAssemblies.has(id)) {
            this.expandedAssemblies.delete(id);
            delete this.assemblyBoxFilter[id];
            this.renderAssemblies();
        } else {
            this.expandedAssemblies.add(id);
            this.renderAssemblies(); // Render immediately to expand

            // Buscar dados completos das etiquetas para exibir tipos corretos
            const assembly = this.historyData.find(a => String(a.id) === id);
            if (assembly && !assembly._labelsFetched) {
                try {
                    const labelIds = assembly.scanned_labels ? JSON.parse(assembly.scanned_labels) : [];
                    const actualIds = labelIds.map(lid => typeof lid === 'object' && lid !== null ? lid.id : lid).filter(x => x !== null && x !== undefined && String(x).trim() !== '');
                    if (actualIds.length > 0) {
                        const labelsRes = await app.apiRequest(`/api/labels?view=montagem&ids=${actualIds.join(',')}`);
                        if (labelsRes.ok) {
                            const fetchedLabels = await labelsRes.json();
                            console.log('[expandDetails] Fetched labels para assembly', id, ':', fetchedLabels.length, 'etiquetas');
                            assembly.scanned_labels_data = fetchedLabels;
                            assembly._labelsFetched = true;
                            if (this.expandedAssemblies.has(id)) {
                                this.renderAssemblies();
                            }
                        }
                    }
                } catch(e) {
                    console.error('Erro ao buscar dados de etiquetas:', e);
                }
            }

            if (!this.photosCache[id]) {
                this._loadPhotos(id).then(() => {
                    if (this.expandedAssemblies.has(id)) {
                        this.renderAssemblies();
                    }
                });
            }
        }
    },

    toggleFilter(status) {
        if (this.statusFilter === status) {
            this.statusFilter = null; // desativar filtro se clicar no mesmo
        } else {
            this.statusFilter = status;
        }
        this._updateFilterUI();
        this.renderAssemblies();
    },

    _updateFilterUI() {
        const btnAguardando = document.getElementById('filterMontagemAguardando');
        const btnConcluido = document.getElementById('filterMontagemConcluido');
        
        if (btnAguardando) {
            if (this.statusFilter === 'aguardando') {
                btnAguardando.style.border = '2px solid var(--warning-color)';
                btnAguardando.style.backgroundColor = 'rgba(243, 156, 18, 0.2)';
            } else {
                btnAguardando.style.border = '1px solid var(--border-color)';
                btnAguardando.style.backgroundColor = 'var(--bg-tertiary)';
            }
        }
        
        if (btnConcluido) {
            if (this.statusFilter === 'concluido') {
                btnConcluido.style.border = '2px solid var(--success-color)';
                btnConcluido.style.backgroundColor = 'rgba(46, 204, 113, 0.2)';
            } else {
                btnConcluido.style.border = '1px solid var(--border-color)';
                btnConcluido.style.backgroundColor = 'var(--bg-tertiary)';
            }
        }
    },

    filterByBox(assemblyId, boxNumber) {
        assemblyId = String(assemblyId);
        if (this.assemblyBoxFilter[assemblyId] === boxNumber) {
            delete this.assemblyBoxFilter[assemblyId];
        } else {
            this.assemblyBoxFilter[assemblyId] = boxNumber;
        }
        this.renderAssemblies();
    },

    clearBoxFilter(assemblyId) {
        assemblyId = String(assemblyId);
        delete this.assemblyBoxFilter[assemblyId];
        this.renderAssemblies();
    },

    filterByType(assemblyId, typeKey) {
        assemblyId = String(assemblyId);
        if (this.assemblyTypeFilter[assemblyId] === typeKey) {
            delete this.assemblyTypeFilter[assemblyId];
        } else {
            this.assemblyTypeFilter[assemblyId] = typeKey;
        }
        this.renderAssemblies();
    },

    clearTypeFilter(assemblyId) {
        assemblyId = String(assemblyId);
        delete this.assemblyTypeFilter[assemblyId];
        this.renderAssemblies();
    },

    _buildLabelList(labelIds, labelDataArray, allLabels) {
        const items = [];
        labelIds.forEach(lid => {
            const actualId = typeof lid === 'object' && lid !== null ? lid.id : lid;
            const boxId = typeof lid === 'object' && lid !== null ? (lid.box || 1) : 1;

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

            items.push({ actualId, boxId, code, noteType, valor, status });
        });
        return items;
    },

    _getTypeConfig(tipo) {
        if (!tipo) tipo = 'Desconhecido';
        const t = String(tipo).toLowerCase();
        if (/nota 2(?!\d)/.test(t) || t === '2') return { key: '2', label: 'Nota 2', bg: '#003366', text: '#ffffff' };
        if (/nota 5(?!\d)/.test(t) || t === '5') return { key: '5', label: 'Nota 5', bg: '#4A148C', text: '#ffffff' };
        if (/nota 10(?!\d)/.test(t) || t === '10') return { key: '10', label: 'Nota 10', bg: '#B71C1C', text: '#ffffff' };
        if (/nota 20(?!\d)/.test(t) || t === '20') return { key: '20', label: 'Nota 20', bg: '#E65100', text: '#ffffff' };
        if (/nota 50(?!\d)/.test(t) || t === '50') return { key: '50', label: 'Nota 50', bg: '#827717', text: '#ffffff' };
        if (t.includes('nota 100') || t === '100') return { key: '100', label: 'Nota 100', bg: '#004D40', text: '#ffffff' };
        if (t.includes('nota 200') || t === '200') return { key: '200', label: 'Nota 200', bg: '#3E2723', text: '#ffffff' };
        if (t.includes('bloco') || t.includes('bloquinho')) return { key: 'bloco', label: 'Bloquinho', bg: '#E65100', text: '#ffffff' };
        if (t.includes('moeda') && t.includes('miuda')) return { key: 'moedas_miudas', label: 'Moedas Miúdas', bg: '#2E7D32', text: '#ffffff' };
        if (t.includes('moeda')) return { key: 'moedas', label: 'Moedas', bg: '#F9A825', text: '#ffffff' };
        
        let label = tipo;
        if (t.startsWith('nota de ')) label = t.replace(/nota de /i, 'Nota ');
        if (t.startsWith('moeda de ')) label = t.replace(/moeda de /i, 'Moeda ');
        return { key: 'desconhecido', label: label, bg: 'var(--bg-card)', text: 'var(--text-primary)' };
    },

    _renderTypeSummary(items, assemblyId, activeTypeFilter, previsaoMeta, isBoxFiltered = false) {
        const typeMap = {};
        items.forEach(item => {
            const tc = this._getTypeConfig(item.noteType);
            if (!typeMap[tc.key]) typeMap[tc.key] = { count: 0, total: 0, config: tc };
            typeMap[tc.key].count++;
            typeMap[tc.key].total += item.valor;
        });

        const metas = {};
        const metaValues = {};
        if (previsaoMeta && Array.isArray(previsaoMeta)) {
            previsaoMeta.forEach(p => {
                if (p.tipo && p.blocos !== undefined) {
                    const tc = this._getTypeConfig(p.tipo);
                    metas[tc.key] = (metas[tc.key] || 0) + (parseFloat(p.blocos) || 0);
                    metaValues[tc.key] = (metaValues[tc.key] || 0) + (parseFloat(p.valor) || 0);
                    if (!typeMap[tc.key]) typeMap[tc.key] = { count: 0, total: 0, config: tc };
                }
            });
        }

        let cardsHtml = '';
        Object.keys(typeMap).forEach(key => {
            const data = typeMap[key];
            const tc = data.config;
            const metaBlocos = metas[key] || 0;
            const metaTotalValue = metaValues[key] || 0;
            
            if (metaBlocos > 0 || data.count > 0) {
                let statusText = '';
                let statusColor = 'var(--text-muted)';
                let statusBg = 'transparent';
                
                if (isBoxFiltered) {
                    // Modo caixa filtrada: mostrar porcentagem da meta
                    if (metaTotalValue > 0 && data.total > 0) {
                        const pct = Math.round((data.total / metaTotalValue) * 100);
                        if (pct >= 100) {
                            statusText = `✅ ${pct}% da Meta`;
                            statusColor = 'var(--success-color)';
                            statusBg = 'rgba(46, 204, 113, 0.1)';
                        } else {
                            statusText = `📊 ${pct}% da Meta`;
                            statusColor = 'var(--primary)';
                            statusBg = 'rgba(52, 152, 219, 0.1)';
                        }
                    } else if (data.count > 0 && metaTotalValue === 0) {
                        statusText = `Extra +${data.count}`;
                        statusColor = 'var(--warning-color)';
                        statusBg = 'rgba(241, 196, 15, 0.1)';
                    } else if (data.count === 0 && metaTotalValue > 0) {
                        statusText = '0% da Meta';
                        statusColor = 'var(--text-muted)';
                        statusBg = 'transparent';
                    }
                } else {
                    // Modo geral: comparar valor total vs meta
                    if (metaTotalValue > 0) {
                        if (data.total >= metaTotalValue) {
                            if (data.total === metaTotalValue) {
                                statusText = '✅ Meta Atingida';
                                statusColor = 'var(--success-color)';
                                statusBg = 'rgba(46, 204, 113, 0.1)';
                            } else {
                                const excesso = data.total - metaTotalValue;
                                statusText = `Passou +${dashboard.formatCurrency(excesso)}`;
                                statusColor = 'var(--warning-color)';
                                statusBg = 'rgba(241, 196, 15, 0.1)';
                            }
                        } else {
                            const falta = metaTotalValue - data.total;
                            statusText = `Faltam ${dashboard.formatCurrency(falta)}`;
                            statusColor = 'var(--error-color)';
                            statusBg = 'rgba(231, 76, 60, 0.1)';
                        }
                    } else if (data.count > 0) {
                         statusText = `Extra +${data.count}`;
                         statusColor = 'var(--warning-color)';
                         statusBg = 'rgba(241, 196, 15, 0.1)';
                    }
                }

                const isActive = activeTypeFilter === key;
                const cardBg = isActive 
                    ? `linear-gradient(135deg, ${tc.bg}cc 0%, ${tc.bg}88 50%, ${tc.bg}44 100%)`
                    : 'var(--bg-card)';
                const cardBorder = isActive ? tc.bg : 'var(--border-color)';
                const cardTextColor = isActive ? '#fff' : 'var(--text-primary)';
                const mutedColor = isActive ? 'rgba(255,255,255,0.75)' : 'var(--text-muted)';

                const metaLabel = isBoxFiltered ? 'Meta Total' : 'Meta';

                cardsHtml += `
                <div class="type-filter-card" data-assembly-id="${assemblyId}" data-type-key="${key}" style="cursor:pointer; background: ${cardBg}; border-radius: 8px; border: 1px solid ${cardBorder}; padding: 1rem; position: relative; overflow: hidden; border-left: 4px solid ${tc.bg}; flex: 1 1 200px; min-width: 200px; max-width: 250px; transition: all 0.2s ease;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.8rem;">
                        <strong style="color: ${cardTextColor}; font-size: 0.95rem;">${tc.label}</strong>
                        <span style="font-size: 0.7rem; color: ${mutedColor};">${isActive ? '✕ Limpar' : 'Filtrar'}</span>
                    </div>
                    
                    <div style="display: flex; justify-content: space-between; font-size: 0.85rem; color: ${mutedColor}; margin-bottom: 0.2rem;">
                        <span>${metaLabel}: <strong style="color:${cardTextColor};">${metaBlocos}</strong></span>
                        <span>${isBoxFiltered ? 'Nesta Cx' : 'Lido'}: <strong style="color:${cardTextColor};">${data.count}</strong></span>
                    </div>
                    
                    <div style="display: flex; justify-content: space-between; font-size: 0.85rem; color: ${mutedColor}; margin-bottom: 0.8rem;">
                        <span>${dashboard.formatCurrency(metaTotalValue)}</span>
                        <span>${dashboard.formatCurrency(data.total)}</span>
                    </div>
                    
                    <div style="background: ${statusBg}; color: ${statusColor}; padding: 0.4rem; border-radius: 4px; text-align: center; font-size: 0.85rem; font-weight: bold; border: 1px solid ${statusColor}40;">
                        ${statusText}
                    </div>
                </div>`;
            }
        });

        if (cardsHtml) {
             return `<div style="display: flex; flex-wrap: wrap; gap: 1rem; margin-top: 0.5rem;">${cardsHtml}</div>`;
        }
        return '';
    },

    renderAssemblies() {
        const tbody = document.getElementById('montagemHistoryTableBody');
        if (!this.historyData || this.historyData.length === 0) {
            tbody.innerHTML = '<tr><td colspan="9" class="text-center text-muted">Nenhuma montagem encontrada.</td></tr>';
            return;
        }

        // Filtrar por evento selecionado
        const eventFilter = document.getElementById('montagemFilterEvent');
        const selectedEvent = eventFilter ? eventFilter.value.trim() : '';
        let filteredData = selectedEvent
            ? this.historyData.filter(a => {
                const key = a.event_id || a.event_name;
                return key === selectedEvent || (a.event_name && a.event_name.toLowerCase().includes(selectedEvent.toLowerCase()));
            })
            : this.historyData;

        // Filtrar por status se o toggle estiver ativo
        if (this.statusFilter) {
            filteredData = filteredData.filter(a => {
                const labelIds = a.scanned_labels ? JSON.parse(a.scanned_labels) : [];
                const labelCount = labelIds.length;
                const isParcial = a.status === 'parcial';
                const isConcluded = a.status === 'concluido' || (!isParcial && labelCount > 0);
                if (this.statusFilter === 'concluido') return isConcluded;
                if (this.statusFilter === 'parcial') return isParcial;
                if (this.statusFilter === 'aguardando') return !isConcluded && !isParcial;
                return true;
            });
        }

        if (filteredData.length === 0) {
            tbody.innerHTML = '<tr><td colspan="9" class="text-center text-muted">Nenhuma montagem encontrada para este evento.</td></tr>';
            return;
        }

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
            return new Date(assembly.created_at || 0);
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
            
            if (!dateObj) dateObj = new Date(assembly.created_at);
            if (isNaN(dateObj.getTime())) return '-';
            
            const day = String(dateObj.getDate()).padStart(2, '0');
            const month = String(dateObj.getMonth() + 1).padStart(2, '0');
            const days = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
            const dayName = days[dateObj.getDay()];
            
            return `<span style="font-size:0.85em; color:var(--text-secondary); font-weight:600;">${day}/${month}</span><br><span style="font-weight:700; font-size:1.1em; color:var(--primary); text-transform:capitalize;">${dayName}</span>`;
        };

        // Ordenar: não-concluídos primeiro, concluídos por último. Crescente por data.
        filteredData.sort((a, b) => {
            const aLabels = a.scanned_labels ? JSON.parse(a.scanned_labels) : [];
            const bLabels = b.scanned_labels ? JSON.parse(b.scanned_labels) : [];
            const aIsConcluded = a.status === 'concluido' || (a.status !== 'parcial' && aLabels.length > 0);
            const bIsConcluded = b.status === 'concluido' || (b.status !== 'parcial' && bLabels.length > 0);
            if (aIsConcluded !== bIsConcluded) return aIsConcluded ? 1 : -1;
            return getEventDate(a) - getEventDate(b);
        });

        let html = '';
        const allLabels = dashboard.data || [];

        let aguardandoCount = 0;
        let montadosCount = 0;
        
        const summaryPrevisao = {};

        filteredData.forEach(a => {
            const labelIds = a.scanned_labels ? JSON.parse(a.scanned_labels) : [];
            const labelCount = a.label_count !== undefined ? a.label_count : labelIds.length;
            
            const isParcial = a.status === 'parcial';
            // Se tiver status 'concluido', é concluído. Senão, se tiver labels e não for parcial, é concluído.
            const isConcluded = a.status === 'concluido' || (!isParcial && labelCount > 0);
            
            if (isConcluded) montadosCount++;
            else {
                aguardandoCount++;
                if (a.box_data) {
                    try {
                        const parsed = JSON.parse(a.box_data);
                        parsed.forEach(item => {
                            if (item.tipo && item.blocos !== undefined) {
                                if (!summaryPrevisao[item.tipo]) summaryPrevisao[item.tipo] = 0;
                                summaryPrevisao[item.tipo] += parseFloat(item.blocos) || 0;
                            }
                        });
                    } catch(e) {}
                }
            }

            const boxes = a.box_count || 0;
            const strId = String(a.id);
            const isExpanded = this.expandedAssemblies.has(strId) || this.expandedAssemblies.has(a.id);
            const activeBoxFilter = this.assemblyBoxFilter[String(a.id)] || null;
            
            let rowStyle = 'cursor: pointer; border-left: 4px solid var(--warning-color);';
            if (isConcluded) {
                rowStyle = 'cursor: pointer; background: linear-gradient(90deg, rgba(46, 204, 113, 0.08) 0%, transparent 100%); border-left: 4px solid var(--success-color);';
            } else if (isParcial) {
                rowStyle = 'cursor: pointer; background: linear-gradient(90deg, rgba(52, 152, 219, 0.08) 0%, transparent 100%); border-left: 4px solid var(--primary);';
            }
            
            let statusHtml = '<span style="color: var(--warning-color); font-weight: 600;">⏳ Aguardando</span>';
            if (isConcluded) {
                statusHtml = '<span style="color: var(--success-color); font-weight: 600;">✔️ Concluído</span>';
            } else if (isParcial) {
                statusHtml = '<span style="color: var(--primary); font-weight: 600;">🔄 Montagem Parcial</span>';
            }

            const editBtnTitle = isParcial ? 'Continuar Montagem' : 'Editar Montagem';
            const editBtnIcon = isParcial 
                ? '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="none" style="vertical-align: middle;"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>'
                : '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>';

            // Calcular valor previsto para montagens aguardando
            let displayValue = a.total_value;
            let valorPrevisto = 0;
            let isPrevisao = false;
            if (!isConcluded && a.box_data) {
                try {
                    const parsedBD = JSON.parse(a.box_data);
                    if (parsedBD.length > 0 && parsedBD[0].tipo !== undefined) {
                        parsedBD.forEach(item => {
                            valorPrevisto += parseFloat(item.valor) || 0;
                        });
                        if (valorPrevisto > 0) {
                            displayValue = valorPrevisto;
                            isPrevisao = true;
                        }
                    }
                } catch(e) {}
            }

            const totalValueHtml = isPrevisao
                ? `<span style="color: var(--warning-color); font-weight: bold;" title="Valor previsto (previsão de troco)">Prev: ${dashboard.formatCurrency(displayValue)}</span>`
                : `<span style="color: var(--success-color); font-weight: bold;">${dashboard.formatCurrency(displayValue)}</span>`;

            html += `
                <tr style="${rowStyle}" onclick="montagem.toggleAssemblyExpand(event, '${a.id}')">
                    <td style="text-align: center;">${formatEventDate(a)}</td>
                    
                    <td style="text-align: center;">
                        <strong>${app.escapeHtml(a.event_name)}</strong>
                        <br><small class="text-muted" style="color: var(--primary);">${app.escapeHtml(a.client_name || 'Sem Parceiro')} ${a.manager_names ? ' | Gerente: ' + app.escapeHtml(a.manager_names) : ''}</small>
                    </td>
                    <td style="text-align: center;">${a.created_by_username || '-'}</td>
                    <td style="text-align: center;">${labelCount}</td>
                    <td style="text-align: center;">📦 ${boxes}</td>
                    <td style="text-align: center;">📷 ${a.photo_count || 0}</td>
                    <td style="text-align: center;">${totalValueHtml}</td>
                    <td style="text-align: center;">${statusHtml}</td>
                    <td style="text-align: center; white-space: nowrap;">
                        <button class="btn btn-info" style="padding: 0.3rem; margin-right: 0.25rem;" onclick="event.stopPropagation(); montagem.expandAssemblyDetails('${a.id}')" title="Ver Detalhes"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle; transition: transform 0.2s; ${isExpanded ? 'transform: rotate(180deg);' : ''}"><polyline points="6 9 12 15 18 9"></polyline></svg></button>
                        <button class="btn btn-secondary" style="padding: 0.3rem; margin-right: 0.25rem;" onclick="event.stopPropagation(); montagem.openPhotoUpload('${a.id}')" title="Enviar Foto"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg></button>
                        <button class="btn ${isParcial ? 'btn-primary' : 'btn-secondary'}" style="padding: 0.3rem; margin-right: 0.25rem;" onclick="event.stopPropagation(); montagem.editAssembly('${a.id}')" title="${editBtnTitle}">${editBtnIcon}</button>
                        <button class="btn btn-secondary" style="padding: 0.3rem; margin-right: 0.25rem;" onclick="event.stopPropagation(); montagem.reprintTotalLabels('${a.id}')" title="Reimprimir Etiquetas de Total"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg></button>
                        <button class="btn btn-secondary" style="padding: 0.3rem; margin-right: 0.25rem;" onclick="event.stopPropagation(); montagem.reprintSubtotalLabels('${a.id}')" title="Reimprimir Etiquetas de Subtotal"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line></svg></button>
                        <button class="btn btn-error" style="padding: 0.3rem;" onclick="event.stopPropagation(); montagem.deleteAssembly('${a.id}')" title="Excluir Montagem"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg></button>
                    </td>
                </tr>
            `;

            if (isExpanded) {
                const labelDataArray = a.scanned_labels_data || [];
                const allItems = this._buildLabelList(labelIds, labelDataArray, allLabels);

                let metaPrevistaHtml = '';
                let previsaoMeta = null;
                try {
                    if (a.box_data) {
                        try {
                            const parsedBD = typeof a.box_data === 'string' ? JSON.parse(a.box_data) : a.box_data;
                            if (Array.isArray(parsedBD) && parsedBD.length > 0 && parsedBD[0].tipo !== undefined && parsedBD[0].blocos !== undefined) {
                                previsaoMeta = parsedBD;
                            }
                        } catch(e) {}
                    }
                    if (a.event_parameters) {
                        try {
                            const ep = typeof a.event_parameters === 'string' ? JSON.parse(a.event_parameters) : a.event_parameters;
                            if (ep && ep.previsaoMeta) {
                                if (Array.isArray(ep.previsaoMeta)) {
                                    previsaoMeta = ep.previsaoMeta;
                                } else if (!previsaoMeta || !Array.isArray(previsaoMeta)) {
                                    previsaoMeta = ep.previsaoMeta;
                                }
                            }
                        } catch(e) {}
                    }

                    if (previsaoMeta) {
                        if (Array.isArray(previsaoMeta)) {
                            const totalMeta = previsaoMeta.reduce((sum, item) => sum + (item ? parseFloat(item.valor) || 0 : 0), 0);
                            metaPrevistaHtml = `
                                <tr class="row-sub-item" style="background-color: var(--bg-surface);">
                                    <td colspan="9" style="padding: 0.8rem 1rem; border-bottom: 1px solid var(--border-color);">
                                        <div style="display: flex; align-items: center; gap: 0.5rem;">
                                            <span style="font-size: 1.1rem;">🎯</span>
                                            <strong style="color: var(--text-primary); font-size: 0.95rem;">Meta Prevista Total:</strong>
                                            <span style="color: var(--warning-color); font-weight: bold; font-size: 1.05rem;">${dashboard.formatCurrency(totalMeta)}</span>
                                        </div>
                                    </td>
                                </tr>
                            `;
                        } else if (typeof previsaoMeta === 'number' || !isNaN(parseFloat(previsaoMeta))) {
                            // Legado: previsaoMeta é apenas o valor total numérico
                            metaPrevistaHtml = `
                                <tr class="row-sub-item" style="background-color: var(--bg-surface);">
                                    <td colspan="9" style="padding: 0.8rem 1rem; border-bottom: 1px solid var(--border-color);">
                                        <div style="display: flex; align-items: center; gap: 0.5rem;">
                                            <span style="font-size: 1.1rem;">🎯</span>
                                            <strong style="color: var(--text-primary); font-size: 0.95rem;">Meta Prevista Total:</strong>
                                            <span style="color: var(--warning-color); font-weight: bold; font-size: 1.05rem;">${dashboard.formatCurrency(parseFloat(previsaoMeta))}</span>
                                        </div>
                                    </td>
                                </tr>
                            `;
                        }
                    }
                } catch (e) {
                    console.error("Erro ao renderizar meta prevista:", e);
                }
                html += metaPrevistaHtml;

                // --- Resumo de Caixas (clicáveis para filtrar) ---
                if (a.box_data) {
                    try {
                        const boxDataArray = JSON.parse(a.box_data);
                        if (boxDataArray && boxDataArray.length > 0) {
                            let boxesHtml = '';

                            // Botão "Todos"
                            const allActive = !activeBoxFilter;
                            boxesHtml += `<div onclick="event.stopPropagation(); montagem.clearBoxFilter('${a.id}')" style="display:inline-block; margin-right:0.5rem; margin-top:0.3rem; background: ${allActive ? 'var(--primary)' : 'var(--bg-card)'}; color: ${allActive ? '#fff' : 'var(--text-primary)'}; padding: 0.3rem 0.7rem; border-radius:6px; font-size:0.85rem; cursor:pointer; transition: all 0.15s ease; border: 1px solid ${allActive ? 'var(--primary)' : 'var(--border-color)'};">📋 <strong>Todos</strong> <span style="opacity:0.8;">(${allItems.length})</span></div>`;

                            boxDataArray.forEach(b => {
                                const isActive = activeBoxFilter === b.box;
                                const boxLabelCount = allItems.filter(i => i.boxId === b.box).length;
                                boxesHtml += `<div onclick="event.stopPropagation(); montagem.filterByBox('${a.id}', ${b.box})" style="display:inline-block; margin-right:0.5rem; margin-top:0.3rem; background: ${isActive ? 'var(--primary)' : 'var(--bg-card)'}; color: ${isActive ? '#fff' : 'var(--text-primary)'}; padding: 0.3rem 0.7rem; border-radius:6px; border-left:3px solid ${isActive ? '#fff' : 'var(--primary)'}; font-size:0.85rem; cursor:pointer; transition: all 0.15s ease; border: 1px solid ${isActive ? 'var(--primary)' : 'var(--border-color)'};">📦 <strong>Caixa ${b.box}</strong>: <span style="font-weight:bold;">${dashboard.formatCurrency(b.subtotal)}</span> <span style="opacity:0.7;">(${boxLabelCount})</span></div>`;
                            });
                            html += `
                                <tr class="row-sub-item" style="background-color: var(--bg-surface);">
                                    <td colspan="9" style="padding: 0.8rem 1rem;">
                                        <div style="margin-bottom:0.4rem;"><strong style="font-size:0.85rem; color:var(--text-muted);">Filtrar por Caixa:</strong></div>
                                        ${boxesHtml}
                                    </td>
                                </tr>
                            `;
                        }
                    } catch(e) {}
                }

                // --- Resumo e Metas por tipo ---
                const itemsForSummary = activeBoxFilter ? allItems.filter(i => i.boxId === activeBoxFilter) : allItems;
                const activeTypeFilter = this.assemblyTypeFilter[String(a.id)] || null;
                const typeSummaryHtml = this._renderTypeSummary(itemsForSummary, a.id, activeTypeFilter, previsaoMeta, !!activeBoxFilter);
                if (typeSummaryHtml) {
                    const filterLabel = activeBoxFilter ? ` (Filtro: Caixa ${activeBoxFilter})` : '';
                    html += `
                        <tr class="row-sub-item" style="background-color: var(--bg-surface);">
                            <td colspan="9" style="padding: 0.5rem 1rem;">
                                ${activeTypeFilter ? `<div style="margin-bottom:0.4rem;"><strong style="font-size:0.85rem; color:var(--text-muted);">Filtro Ativo:</strong><div onclick="event.stopPropagation(); montagem.clearTypeFilter('${a.id}')" style="cursor:pointer; display:inline-flex; align-items:center; margin-left:0.5rem; background: var(--bg-card); color: var(--text-primary); padding: 0.2rem 0.6rem; border-radius:6px; font-size:0.8rem; transition: all 0.15s ease; border: 1px solid var(--border-color);">📋 <strong>Limpar Filtro</strong></div></div>` : ''}
                                ${typeSummaryHtml}
                            </td>
                        </tr>
                    `;
                }

                // --- Fotos ---
                const photos = this.photosCache[a.id] || [];
                if (photos.length > 0) {
                    let photosHtml = '';
                    photos.forEach(p => {
                        photosHtml += `<div style="display:inline-block; position:relative; margin: 0.3rem;">
                            <img src="${p.image}" alt="${p.filename}" style="width: 120px; height: 90px; object-fit: cover; border-radius: 6px; border: 1px solid var(--border-color); cursor: pointer;" onclick="event.stopPropagation(); montagem.viewPhoto(${a.id}, ${p.id})" />
                            <button onclick="event.stopPropagation(); montagem.deletePhoto(${a.id}, ${p.id})" style="position:absolute; top:2px; right:2px; background:rgba(239,68,68,0.9); color:#fff; border:none; border-radius:50%; width:20px; height:20px; font-size:11px; cursor:pointer; display:flex; align-items:center; justify-content:center; line-height:1;" title="Excluir foto">&times;</button>
                        </div>`;
                    });
                    html += `
                        <tr class="row-sub-item" style="background-color: var(--bg-surface);">
                            <td colspan="9" style="padding: 0.5rem 1rem;">
                                <div style="margin-bottom:0.3rem;"><strong style="font-size:0.85rem; color:var(--text-muted);">📷 Fotos (${photos.length}):</strong></div>
                                <div style="display: flex; flex-wrap: wrap; gap: 0.3rem;">${photosHtml}</div>
                            </td>
                        </tr>
                    `;
                }

                // --- Lista de etiquetas (filtrada se aplicável) ---
                if (labelCount > 0) {
                    let filteredItems = activeBoxFilter ? allItems.filter(i => i.boxId === activeBoxFilter) : allItems;
                    if (activeTypeFilter) {
                        filteredItems = filteredItems.filter(i => this._getTypeConfig(i.noteType).key === activeTypeFilter);
                    }

                    // Campo de busca
                    const searchId = `labelSearch_${a.id}`;
                    const currentSearch = this._labelSearchTerms && this._labelSearchTerms[String(a.id)] || '';
                    html += `
                        <tr class="row-sub-item" style="background-color: var(--bg-surface);">
                            <td colspan="9" style="padding: 0.4rem 1rem;">
                                <input type="text" class="label-search-input" data-assembly-id="${a.id}" 
                                    placeholder="🔍 Buscar etiqueta por código ou ID..." 
                                    value="${currentSearch}"
                                    style="width: 100%; max-width: 400px; padding: 0.4rem 0.8rem; border: 1px solid var(--border-color); border-radius: 6px; font-size: 0.85rem; background: var(--bg-card); color: var(--text-primary); outline: none;"
                                    onclick="event.stopPropagation();">
                            </td>
                        </tr>
                    `;

                    // Aplicar filtro de texto
                    if (currentSearch) {
                        const term = currentSearch.toLowerCase();
                        filteredItems = filteredItems.filter(i => 
                            String(i.actualId).toLowerCase().includes(term) ||
                            String(i.code).toLowerCase().includes(term) ||
                            String(i.noteType).toLowerCase().includes(term)
                        );
                    }

                    if (filteredItems.length === 0 && (activeBoxFilter || activeTypeFilter || currentSearch)) {
                        html += `
                            <tr class="row-sub-item" style="background-color: var(--bg-secondary);">
                                <td colspan="9" class="text-center text-muted" style="padding: 1rem;">Nenhuma etiqueta encontrada.</td>
                            </tr>
                        `;
                    }

                    filteredItems.forEach(item => {
                        let statusColor = 'var(--text-muted)';
                        let statusText = item.status;
                        if (item.status === 'consumida') { statusColor = 'var(--error-color)'; statusText = 'Consumida'; }
                        else if (item.status === 'em reutilizacao') { statusColor = 'var(--warning-color)'; statusText = 'Em Reutilização'; }
                        else if (item.status === 'montada') { statusColor = 'var(--primary)'; statusText = 'Montada'; }

                        html += `
                            <tr class="row-sub-item" style="background-color: var(--bg-secondary);">
                                <td colspan="2"><span style="display:inline-block; width: 1.5rem; text-align: right; margin-right: 0.5rem; color: var(--text-muted);">&#8627;</span><strong>#${item.actualId}</strong> <small class="text-muted">(${item.code === '-' ? '-' : item.code}) <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="cursor: pointer; margin-left: 4px; color: var(--primary); vertical-align: middle;" onclick="app.copyToClipboard('${item.code}')" title="Copiar código"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></small></td>
                                <td><strong>${item.noteType}</strong></td>
                                <td><strong>Caixa ${item.boxId}${isParcial && item.boxId > boxes ? ' (Aberta)' : ''}</strong></td>
                                <td style="color: var(--text-muted);">${dashboard.formatCurrency(item.valor)}</td>
                                <td style="text-align: center;"><span style="color: ${statusColor}; font-weight: bold; font-size: 0.85rem;">${statusText}</span></td>
                                <td colspan="3"></td>
                            </tr>
                        `;
                    });
                }
            }
        });
        tbody.innerHTML = html;

        // Event delegation para cards de tipo (inline onclick falhava silenciosamente)
        tbody.querySelectorAll('.type-filter-card').forEach(card => {
            card.addEventListener('click', (e) => {
                e.stopPropagation();
                const aid = card.dataset.assemblyId;
                const tkey = card.dataset.typeKey;
                this.filterByType(aid, tkey);
            });
        });

        // Event delegation para busca de etiquetas
        tbody.querySelectorAll('.label-search-input').forEach(input => {
            let debounceTimer;
            input.addEventListener('input', (e) => {
                e.stopPropagation();
                clearTimeout(debounceTimer);
                const aid = String(input.dataset.assemblyId);
                debounceTimer = setTimeout(() => {
                    if (!this._labelSearchTerms) this._labelSearchTerms = {};
                    this._labelSearchTerms[aid] = input.value;
                    this.renderAssemblies();
                    // Re-focar e posicionar cursor no input após re-render
                    const newInput = tbody.querySelector(`.label-search-input[data-assembly-id="${aid}"]`);
                    if (newInput) {
                        newInput.focus();
                        newInput.setSelectionRange(newInput.value.length, newInput.value.length);
                    }
                }, 200);
            });
        });

        const aguardandoEl = document.getElementById('montagemAguardandoCount');
        if (aguardandoEl) aguardandoEl.textContent = aguardandoCount;
        const montadosEl = document.getElementById('montagemMontadosCount');
        if (montadosEl) montadosEl.textContent = montadosCount;

        const summaryContainer = document.getElementById('montagemPrevisaoSummaryContainer');
        const summaryItems = document.getElementById('montagemPrevisaoSummaryItems');
        if (summaryContainer && summaryItems) {
            const types = Object.keys(summaryPrevisao);
            if (types.length > 0) {
                // Renderizar primeiro sem indicadores (carregando)
                const typeColors = {
                    'Nota 2': '#3498db',
                    'Nota 5': '#9b59b6',
                    'Nota 10': '#722f37',
                    'Nota 20': '#2ecc71',
                    'Bloquinho': '#e67e22',
                    'Moedas Miudas': '#2ecc71',
                    'Moedas Miúdas': '#2ecc71',
                    'Moeda - R$ 0,50': '#f1c40f',
                    'Moeda - R$ 1,00': '#f1c40f',
                    'Moedas': '#f1c40f'
                };

                // Mapear nomes do summaryPrevisao para keys da blocagem
                const typeToKey = (type) => {
                    const t = String(type || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                    if (t.includes('nota 2') || t === '2') return 'tipo_2';
                    if (t.includes('nota 5') || t === '5') return 'tipo_5';
                    if (t.includes('nota 10') || t === '10') return 'tipo_10';
                    if (t.includes('bloquinho') || t.includes('bloco')) return 'tipo_bloco';
                    if (t.includes('moeda') && t.includes('miuda')) return 'tipo_moedas_miudas';
                    if (t.includes('moeda')) return 'tipo_moedas';
                    return null;
                };

                // Buscar dados da blocagem e renderizar com indicadores (usando cache de 30s para não disparar request a cada tecla)
                const renderWithBlocagem = async () => {
                    let sistemaCounts = {};
                    let montadaCounts = {};
                    let previsaoCounts = {};
                    try {
                        const now = new Date();
                        const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
                        const resp = await app.cachedApiRequest('/api/blocagem/status?month=' + currentMonth, 30000);
                        if (resp.ok) {
                            const data = await resp.json();
                            sistemaCounts = data.sistema || {};
                            montadaCounts = data.montada || {};
                            previsaoCounts = data.previsao || {};
                        }
                    } catch(e) {
                        console.error('Erro ao buscar blocagem para resumo:', e);
                    }

                    let sHtml = '';
                    types.sort().forEach(type => {
                        const color = typeColors[type] || 'var(--primary)';
                        const key = typeToKey(type);
                        const needed = summaryPrevisao[type];
                        const totalStock = key ? (sistemaCounts[key] || 0) : 0;
                        const montadas = key ? (montadaCounts[key] || 0) : 0;
                        const disponivel = totalStock - montadas;
                        const previsao = key ? (parseInt(previsaoCounts[key]) || 0) : 0;
                        const isUntrackedSpecial = type === 'Moedas Miudas' || type === 'Nota 20';
                        const isTracked = !isUntrackedSpecial && key && (totalStock > 0 || previsao > 0);
                        let icon, stockInfo;
                        
                        if (isUntrackedSpecial) {
                            // "com certo" e sem total disponível (pode usar um ícone extra se quiserem, mas ✅ atende ao 'certo')
                            icon = '✅'; 
                            stockInfo = ' <span style="font-size: 0.75rem; opacity: 0.8;">❓</span>';
                        } else if (!key || !isTracked) {
                            icon = '❓';
                            stockInfo = '';
                        } else {
                            icon = disponivel >= needed ? '✅' : '❌';
                            stockInfo = ` <span style="font-size: 0.75rem; opacity: 0.8;">(disponível: ${disponivel})</span>`;
                        }
                        
                        sHtml += `<span style="background: var(--bg-card); padding: 0.2rem 0.6rem; border-radius: 4px; border: 1px solid var(--border-color); border-left: 4px solid ${color}; font-weight: bold;">${icon} <span style="color: ${color};">${type}:</span> ${needed}${stockInfo}</span>`;
                    });
                    summaryItems.innerHTML = sHtml;
                };

                // Renderizar placeholder primeiro, depois com dados
                let sHtml = '';
                types.sort().forEach(type => {
                    const color = typeColors[type] || 'var(--primary)';
                    sHtml += `<span style="background: var(--bg-card); padding: 0.2rem 0.6rem; border-radius: 4px; border: 1px solid var(--border-color); border-left: 4px solid ${color}; font-weight: bold;"><span style="color: ${color};">${type}:</span> ${summaryPrevisao[type]} <span style="font-size: 0.75rem; opacity: 0.5;">⏳</span></span>`;
                });
                summaryItems.innerHTML = sHtml;
                summaryContainer.style.display = 'flex';

                renderWithBlocagem();
            } else {
                summaryContainer.style.display = 'none';
                summaryItems.innerHTML = '';
            }
        }
    },

    // --- Fotos ---

    openPhotoUpload(assemblyId) {
        const isMobile = this._isMobile();
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        if (isMobile) {
            // No mobile, abre a câmera traseira diretamente (sem multiple, pois conflita com capture="environment")
            input.capture = 'environment';
            input.setAttribute('capture', 'environment');
        } else {
            input.multiple = true;
        }
        input.style.display = 'none';
        document.body.appendChild(input);

        const cleanupInput = () => {
            if (input.parentNode) input.parentNode.removeChild(input);
        };

        input.onchange = async (e) => {
            const files = Array.from(e.target.files || []);
            cleanupInput();
            if (files.length === 0) return;
            
            if (typeof app.showLoading === 'function') app.showLoading();
            try {
                // Aguarda o upload de todas as fotos selecionadas
                await Promise.all(files.map(file => this._processAndUploadPhoto(assemblyId, file)));
            } finally {
                if (typeof app.hideLoading === 'function') app.hideLoading();
            }
            
            if (this._isMobile()) {
                // Em navegadores móveis, input.click() é bloqueado se não for originado DIRETAMENTE de um clique síncrono.
                // Como o upload usa await (assíncrono), o window.confirm ou setTimeout quebram a cadeia de interação.
                // A solução é criar um pequeno modal customizado onde o usuário clica e aciona o input diretamente.
                
                const overlay = document.createElement('div');
                overlay.style.position = 'fixed';
                overlay.style.top = '0'; overlay.style.left = '0'; overlay.style.width = '100%'; overlay.style.height = '100%';
                overlay.style.backgroundColor = 'rgba(0,0,0,0.6)';
                overlay.style.display = 'flex';
                overlay.style.alignItems = 'center';
                overlay.style.justifyContent = 'center';
                overlay.style.zIndex = '10000';
                
                const box = document.createElement('div');
                box.style.background = 'var(--bg-card)';
                box.style.padding = '1.5rem';
                box.style.borderRadius = '8px';
                box.style.textAlign = 'center';
                box.style.maxWidth = '90%';
                box.style.boxShadow = '0 10px 25px rgba(0,0,0,0.5)';
                
                box.innerHTML = `
                    <h3 style="margin-top:0; color: var(--success-color);">Foto salva!</h3>
                    <p>Deseja tirar/adicionar outra foto para otimizar o processo?</p>
                    <div style="display:flex; justify-content:center; gap:1rem; margin-top:1.5rem;">
                        <button id="btnNoPhoto" class="btn btn-secondary">Não</button>
                        <button id="btnYesPhoto" class="btn btn-primary">Sim</button>
                    </div>
                `;
                overlay.appendChild(box);
                document.body.appendChild(overlay);
                
                document.getElementById('btnNoPhoto').onclick = () => {
                    document.body.removeChild(overlay);
                    this.loadAssemblies();
                };
                
                document.getElementById('btnYesPhoto').onclick = () => {
                    document.body.removeChild(overlay);
                    this.openPhotoUpload(assemblyId);
                };
            }
        };
        input.click();
    },

    async _processAndUploadPhoto(assemblyId, file) {
        try {
            const base64 = await this._resizeImage(file, 1200, 0.8);
            
            const response = await app.apiRequest(`/api/assemblies/${assemblyId}/photos`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ image: base64, filename: file.name })
            });

            if (response.ok) {
                await this._loadPhotos(assemblyId);
                
                const a = this.historyData.find(x => String(x.id) === String(assemblyId));
                if (a) {
                    a.photo_count = this.photosCache[assemblyId] ? this.photosCache[assemblyId].length : 0;
                }
                
                this.renderAssemblies();
                
                if (typeof app.showToast === 'function') app.showToast('Foto enviada com sucesso!');
            } else {
                const data = await response.json();
                alert(data.error || 'Erro ao enviar foto.');
            }
        } catch (error) {
            console.error('Erro ao enviar foto:', error);
            alert('Falha ao enviar a foto: ' + (error.message || 'Erro desconhecido'));
        }
    },

    _resizeImage(file, maxWidth, quality) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                const img = new Image();
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    let w = img.width;
                    let h = img.height;
                    if (w > maxWidth) {
                        h = Math.round(h * maxWidth / w);
                        w = maxWidth;
                    }
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, w, h);
                    resolve(canvas.toDataURL('image/jpeg', quality));
                };
                img.onerror = reject;
                img.src = e.target.result;
            };
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    },

    async _loadPhotos(assemblyId) {
        try {
            const response = await app.apiRequest(`/api/assemblies/${assemblyId}/photos`);
            if (response.ok) {
                this.photosCache[assemblyId] = await response.json();
            }
        } catch (error) {
            console.error('Erro ao carregar fotos:', error);
        }
    },

    async deletePhoto(assemblyId, photoId) {
        if (!confirm('Excluir esta foto?')) return;
        try {
            const response = await app.apiRequest(`/api/assemblies/${assemblyId}/photos/${photoId}`, { method: 'DELETE' });
            if (response.ok) {
                await this._loadPhotos(assemblyId);
                const a = this.historyData.find(x => String(x.id) === String(assemblyId));
                if (a) {
                    a.photo_count = this.photosCache[assemblyId] ? this.photosCache[assemblyId].length : 0;
                }
                this.renderAssemblies();
            } else {
                alert('Erro ao excluir foto.');
            }
        } catch (error) {
            console.error('Erro ao excluir foto:', error);
        }
    },

    viewPhoto(assemblyId, photoId) {
        const photos = this.photosCache[assemblyId] || [];
        const photo = photos.find(p => p.id === photoId);
        if (!photo) return;

        const overlay = document.createElement('div');
        overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.85);display:flex;align-items:center;justify-content:center;z-index:10000;cursor:pointer;';
        overlay.onclick = () => overlay.remove();
        const img = document.createElement('img');
        img.src = photo.image;
        img.style.cssText = 'max-width:90%;max-height:90%;border-radius:8px;box-shadow:0 0 40px rgba(0,0,0,0.5);';
        overlay.appendChild(img);
        document.body.appendChild(overlay);
    },

    async deleteAssembly(id) {
        if (!confirm('Deseja realmente excluir esta montagem? A exclusão é irreversível.')) return;
        
        try {
            const response = await app.apiRequest(`/api/assemblies/${id}`, { method: 'DELETE' });
            if (response.ok) {
                this.loadAssemblies();
                try { if (typeof dashboard !== 'undefined' && dashboard.loadLabels) dashboard.loadLabels(); } catch(e) {}
            } else {
                const errData = await response.json().catch(() => ({}));
                alert(errData.error || 'Erro ao excluir montagem.');
            }
        } catch (error) {
            console.error('Erro:', error);
            alert('Falha ao tentar excluir: ' + (error.message || 'Erro desconhecido'));
        }
    },

    async editAssembly(id) {
        app.showLoading('Carregando montagem...');
        try {
            const response = await app.apiRequest(`/api/assemblies?id=${id}`);
            if (response.ok) {
                const assemblies = await response.json();
                const a = assemblies.find(x => String(x.id) === String(id));
                if (!a) { app.hideLoading(); return alert('Montagem não encontrada'); }

                this.editingId = id;
                this.eventId = a.event_id || null;
                this.eventName = a.event_name;
                this.editingClientId = a.client_id || null;
                this.editingClientName = a.client_name || null;
                this._metaConclusionOffered = false;
                this.editingEventParameters = a.event_parameters || null;
                // Restauramos a quantidade original de caixas para que as etiquetas com box > 0 caiam na caixa certa
                this.boxCount = a.box_count || 0;
                
                // Fetch full label objects from pre-enriched backend data
                const enrichedData = a.scanned_labels_data || [];
                this.scannedLabels = [];
                this.totalValue = 0;

                if (enrichedData.length > 0) {
                    this.scannedLabels = enrichedData.map(lbl => ({
                        ...lbl,
                        isLoaded: true,
                        isLoadedFromCurrentEdit: true
                    }));
                    this.totalValue = this.scannedLabels.reduce((sum, l) => sum + dashboard.getLabelValue(l.note_type), 0);
                } else {
                    const labelIds = JSON.parse(a.scanned_labels || '[]');
                    let actualIds = labelIds.map(lid => typeof lid === 'object' && lid !== null ? lid.id : lid).filter(id => id !== null && id !== undefined && String(id).trim() !== '');
                    let allLabels = [];
                    
                    // CORRECAO: O totalValue representa apenas as etiquetas. Não podemos puxar do a.total_value
                    // porque (1) causaria soma dupla no forEach abaixo e (2) montagens criadas pelo Cálculo de Troco 
                    // vêm com total_value = meta (sem ter lido nenhuma etiqueta ainda).
                    this.totalValue = 0;
                    this.scannedLabels = [];
                    
                    if (actualIds.length > 0) {
                        const labelsRes = await app.apiRequest(`/api/labels?ids=${actualIds.join(',')}`);
                        if (labelsRes.ok) {
                            allLabels = await labelsRes.json();
                        }
                    }
                    
                    for (const lid of labelIds) {
                        const actualId = typeof lid === 'object' && lid !== null ? lid.id : lid;
                        const boxId = typeof lid === 'object' && lid !== null ? (lid.box || 1) : 1;
                        
                        const lbl = allLabels.find(x => String(x.id) === String(actualId));
                        if (lbl) {
                            lbl.box = boxId;
                            lbl.isLoaded = true;
                            lbl.isLoadedFromCurrentEdit = true;
                            this.scannedLabels.push(lbl);
                            this.totalValue += dashboard.getLabelValue(lbl.note_type);
                        }
                    }
                }
                // Etiquetas já salvas nesta montagem (status 'montada' por pertencerem a ela)
                this._sessionLabelIds = new Set(this.scannedLabels.map(l => String(l.id)));
                // Carregar troco avulso como entradas
                const savedLooseChange = parseFloat(a.loose_change) || 0;
                this.looseChangeEntries = [];
                this._lcNextId = 1;

                let loadedLooseChange = false;
                if (a.event_parameters) {
                    try {
                        const ep = typeof a.event_parameters === 'string' ? JSON.parse(a.event_parameters) : a.event_parameters;
                        if (ep.looseChangeEntries && ep.looseChangeEntries.length > 0) {
                            ep.looseChangeEntries.forEach(e => {
                                this.looseChangeEntries.push({ id: this._lcNextId++, value: e.value, box: e.box, isLoaded: false });
                            });
                            loadedLooseChange = true;
                        }
                    } catch(e) {}
                }

                if (!loadedLooseChange && savedLooseChange > 0) {
                    this.looseChangeEntries.push({ id: this._lcNextId++, value: savedLooseChange, box: this.boxCount > 0 ? this.boxCount : 1, isLoaded: false });
                }

                // Inicializar Meta de Troco
                this.previsaoMeta = null;
                const metaContainer = document.getElementById('montagemMetaContainer');
                if (a.box_data) {
                    try {
                        const parsedBoxData = JSON.parse(a.box_data);
                        // Verifica se é origem de previsão de troco (tem 'tipo' e 'blocos')
                        if (parsedBoxData.length > 0 && parsedBoxData[0].tipo !== undefined && parsedBoxData[0].blocos !== undefined) {
                            this.previsaoMeta = parsedBoxData;
                        }
                    } catch (e) {}
                }

                if (a.event_parameters) {
                    try {
                        const ep = typeof a.event_parameters === 'string' ? JSON.parse(a.event_parameters) : a.event_parameters;
                        if (ep.previsaoMeta) {
                            this.previsaoMeta = ep.previsaoMeta;
                        }
                    } catch(e) {}
                }
                
                if (this.previsaoMeta) {
                    if (metaContainer) metaContainer.classList.remove('hidden');
                } else {
                    if (metaContainer) metaContainer.classList.add('hidden');
                }
                
                this.manager_ids = [];
                if (a.event_parameters) {
                    try {
                        const ep = typeof a.event_parameters === 'string' ? JSON.parse(a.event_parameters) : a.event_parameters;
                        if (ep.manager_ids) {
                            this.manager_ids = ep.manager_ids;
                        }
                    } catch(e) {}
                }
                if ((!this.manager_ids || this.manager_ids.length === 0) && a.manager_ids) {
                    try {
                        const parsedMgrs = typeof a.manager_ids === 'string' ? JSON.parse(a.manager_ids) : a.manager_ids;
                        if (Array.isArray(parsedMgrs)) this.manager_ids = parsedMgrs;
                    } catch(e) {}
                }

                document.getElementById('btnStartMontagem').classList.add('hidden');
                document.getElementById('montagemHistoryContainer').classList.add('hidden');
                document.getElementById('montagemActiveHeader').classList.remove('hidden');
                document.getElementById('montagemContent').classList.remove('hidden');
                
                document.getElementById('montagemEventName').textContent = this.eventName + ' (Edição)';
                
                this.updateClientSelect();
                this.updateManagerSelect();

                this.updateTable();
                this.renderLooseChangeEntries();
                this.updateMetaUI(); // Garante que a UI de metas atualize com os labels carregados
                this.initScanner();
                app.hideLoading();

            } else {
                app.hideLoading();
                alert('Erro ao carregar montagem.');
            }
        } catch (error) {
            app.hideLoading();
            alert('Erro ao carregar (Tire print disso): ' + error.message + '\n' + error.stack);
            console.error('Erro ao editar montagem:', error);
        }
    },

    getAvailableManagersList(targetDateObj, currentAssemblyId, currentManagerIds = []) {
        const managers = window._activeManagers || [];
        if (!managers.length) return [];
        
        const getYYYYMMDD = (d) => {
            if (!d || isNaN(d.getTime())) return null;
            return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
        };
        
        const targetDateStr = getYYYYMMDD(targetDateObj);
        
        const frequencies = {};
        managers.forEach(m => frequencies[m.id] = 0);
        
        const busyManagerIds = new Set();
        
        (this.historyData || []).forEach(a => {
            let assemblyManagers = [];
            if (a.event_parameters) {
                try {
                    const ep = typeof a.event_parameters === 'string' ? JSON.parse(a.event_parameters) : a.event_parameters;
                    if (ep.manager_ids) assemblyManagers = ep.manager_ids;
                } catch(e) {}
            }
            
            assemblyManagers.forEach(mId => {
                if (frequencies[mId] !== undefined) frequencies[mId]++;
            });
            
            if (targetDateStr && String(a.id) !== String(currentAssemblyId)) {
                let aDateObj;
                try {
                    if (a.event_parameters) {
                        const ep = typeof a.event_parameters === 'string' ? JSON.parse(a.event_parameters) : a.event_parameters;
                        if (ep.event_date) {
                            const parts = ep.event_date.split('-');
                            if (parts.length === 3) aDateObj = new Date(parseInt(parts[0]), parseInt(parts[1])-1, parseInt(parts[2]));
                        }
                    }
                } catch(e) {}
                if (!aDateObj) aDateObj = new Date(a.created_at || 0);
                
                if (getYYYYMMDD(aDateObj) === targetDateStr) {
                    assemblyManagers.forEach(mId => busyManagerIds.add(String(mId)));
                }
            }
        });
        
        const available = managers.filter(m => {
            const isBusy = busyManagerIds.has(String(m.id));
            const isCurrentlySelected = currentManagerIds.some(id => String(id) === String(m.id));
            return !isBusy || isCurrentlySelected;
        });
        
        available.sort((a, b) => {
            const freqA = frequencies[a.id] || 0;
            const freqB = frequencies[b.id] || 0;
            if (freqB !== freqA) return freqB - freqA;
            return a.name.localeCompare(b.name);
        });
        
        return available;
    },

    start() {
        this.editingId = null;
        this.eventId = null;
        this.editingClientId = null;
        this.editingClientName = null;
        this._metaConclusionOffered = false;
        this.editingEventParameters = null;
        this.looseChangeEntries = [];
        this._lcNextId = 1;
        this.boxCount = 0;
        this.manager_ids = [];
        this._sessionLabelIds = new Set();
        
        const select = document.getElementById('montagemEventSelect');
        const input = document.getElementById('montagemEventInput');
        if (select) {
            select.innerHTML = '<option value="" disabled selected>Carregando...</option>';
            select.value = '';
        }
        if (input) {
            input.value = '';
            input.style.display = 'none';
        }
        document.getElementById('montagemEventError').classList.add('hidden');
        
        this.populateStartSelect();
        
        document.getElementById('montagemEventModal').classList.add('active');
        // O select será focado após popular
    },

    populateStartSelect() {
        const select = document.getElementById('montagemEventSelect');
        if (!select) return;
        
        select.innerHTML = '<option value="" disabled selected>Selecione um evento...</option>';
        select.innerHTML += '<option value="AVULSO" style="font-weight:bold; color:var(--primary);">[+] NOVO EVENTO AVULSO</option>';
        
        if (this.historyData) {
            const aguardando = this.historyData.filter(a => a.status === 'aguardando' || a.status === 'parcial');
            aguardando.forEach(a => {
                const opt = document.createElement('option');
                opt.value = a.id;
                const statusSuffix = a.status === 'parcial' ? ' [Montagem Parcial]' : '';
                opt.textContent = `${a.event_name} (${a.client_name || 'Sem Parceiro'})${statusSuffix} - ${dashboard.formatCurrency(a.total_value)}`;
                select.appendChild(opt);
            });
        }
        setTimeout(() => select.focus(), 100);
    },

    onEventSelectChange() {
        const select = document.getElementById('montagemEventSelect');
        const input = document.getElementById('montagemEventInput');
        if (select && select.value === 'AVULSO') {
            input.style.display = '';
            input.focus();
        } else if (input) {
            input.style.display = 'none';
        }
    },

    closeModal() {
        document.getElementById('montagemEventModal').classList.remove('active');
    },

    async confirmStart() {
        const select = document.getElementById('montagemEventSelect');
        const input = document.getElementById('montagemEventInput');
        const err = document.getElementById('montagemEventError');
        
        let eventName = '';
        let selectedId = null;

        if (select && select.value === 'AVULSO') {
            eventName = input.value.trim();
            if (!eventName) {
                err.textContent = 'O nome do evento avulso é obrigatório.';
                err.classList.remove('hidden');
                return;
            }
        } else if (select && select.value) {
            selectedId = select.value;
            const a = this.historyData ? this.historyData.find(x => String(x.id) === String(selectedId)) : null;
            if (a) eventName = a.event_name;
        } else {
            err.textContent = 'Selecione um evento ou crie um avulso.';
            err.classList.remove('hidden');
            return;
        }

        app.showLoading('Iniciando montagem...');

        if (select && select.value !== 'AVULSO') {
            // Se for um evento existente, usaremos a lógica de edição que já faz tudo!
            app.hideLoading();
            this.closeModal();
            this.editAssembly(selectedId);
            return;
        }

        // Gerar novo SSID único antes da verificação para que um novo evento avulso não colida com eventos passados homônimos
        this.eventId = utils.generateUUID();
        this.eventName = eventName;
        this.totalValue = 0;
        this.scannedLabels = [];
        this.manager_ids = [];
        this._sessionLabelIds = new Set();

        this.closeModal();

        this.looseChangeEntries = [];
        this._lcNextId = 1;

        this.previsaoMeta = null;
        const metaContainer = document.getElementById('montagemMetaContainer');
        if (metaContainer) metaContainer.classList.add('hidden');

        document.getElementById('btnStartMontagem').classList.add('hidden');
        document.getElementById('montagemHistoryContainer').classList.add('hidden');
        document.getElementById('montagemActiveHeader').classList.remove('hidden');
        document.getElementById('montagemContent').classList.remove('hidden');
        document.getElementById('montagemEventName').textContent = this.eventName;

        const searchInput = document.getElementById('montagemSearchLidas');
        if (searchInput) searchInput.value = '';

        this.updateClientSelect();
        this.updateManagerSelect();

        this.updateTable();
        this.initScanner();
        app.hideLoading();
    },

    novaEtiqueta() {
        if (!this.isScanning) {
            alert('Você precisa iniciar a montagem primeiro.');
            return;
        }
        if (typeof labelEditor !== 'undefined') {
            labelEditor.lastEventId = this.eventId;
            labelEditor.openModal(null, 'montagem');
        } else {
            alert('Módulo de criação de etiquetas não carregado.');
        }
    },

    stop() {
        if (!confirm('Deseja realmente parar a montagem? Os dados não salvos serão perdidos.')) return;
        
        this.eventId = null;
        this.isScanning = false;
        
        // Remover listener
        const input = document.getElementById('montagemScannerInput');
        if (input) {
            input.value = '';
            input.onkeyup = null;
        }

        document.getElementById('btnStartMontagem').classList.remove('hidden');
        document.getElementById('montagemHistoryContainer').classList.remove('hidden');
        document.getElementById('montagemActiveHeader').classList.add('hidden');
        document.getElementById('montagemContent').classList.add('hidden');
        
        const filterEvent = document.getElementById('montagemFilterEvent');
        if (filterEvent) {
            filterEvent.value = '';
        }
        this.applyPresetFilter(); // Recarregar com filtros garantidos
    },

    initScanner() {
        this.isScanning = true;
        // Garantir que o cache completo de etiquetas esteja carregado/atualizado em background
        this._prefetchLabels();
        const input = document.getElementById('montagemScannerInput');
        if (input) {
            input.value = '';
            input.focus();
            
            setTimeout(() => {
                const header = document.getElementById('montagemActiveHeader');
                if (header) {
                    header.scrollIntoView({ behavior: 'smooth', block: 'start' });
                } else {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                }
            }, 100);

            // Focar no input sempre que clicar na tela para nao perder a leitura
            const scannerBorder = input.closest('div');
            if (scannerBorder) {
                scannerBorder.onclick = (e) => {
                    if (e.target === scannerBorder || e.target === input) {
                        input.focus();
                    }
                };
            }

            // Timer de 10 segundos de inatividade para forçar foco
            if (!this._idleFocusHandler) {
                this._idleFocusHandler = () => {
                    if (this._idleTimeout) clearTimeout(this._idleTimeout);
                    if (this.isScanning) {
                        this._idleTimeout = setTimeout(() => {
                            const inp = document.getElementById('montagemScannerInput');
                            const module = document.getElementById('montagemView');
                            const active = document.activeElement;
                            const isInputActive = active && (active.tagName === 'INPUT' || active.tagName === 'SELECT' || active.tagName === 'TEXTAREA');
                            
                            if (inp && module && !module.classList.contains('hidden')) {
                                if (!isInputActive || active === inp) {
                                    inp.focus();
                                }
                            }
                        }, 10000);
                    }
                };
                document.addEventListener('click', this._idleFocusHandler);
                document.addEventListener('keyup', this._idleFocusHandler);
            }
            this._idleFocusHandler();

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
                        // Se o texto tiver pelo menos 5 chars e foi digitado muito rápido (ex: < 100ms), é scanner
                        const isQR = (this._keyCount >= 5 && timeElapsed < 250);
                        this.onScanSuccess(text, isQR);
                    }
                }
            };

            input.oninput = (e) => {
                if (this._scanTimeout) clearTimeout(this._scanTimeout);
                const text = input.value.trim();
                // Apenas envia automaticamente se parecer um UUID lido pelo scanner (para evitar enter em digitação manual)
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
            isQR = actuallyScanned;
            const searchCode = code.toLowerCase();
            // Evitar multiplas requisições para o mesmo código rápido demais
            if (this.scannedLabels.some(l => String(l.code).toLowerCase() === searchCode || String(l.id) === code)) {
                if (rawCodes.length === 1) {
                    this.playWarningBeep();
                    this.showErrorPopup(`A etiqueta já foi lida nesta montagem!`);
                }
                continue;
            }

            try {
                let matchedLabel = null;
                let matchedFromCache = false;

                // 1. Tentar encontrar no cache O(1) primeiro (0ms de latência)
                if (this.labelsCache) {
                    matchedLabel = this._lookupCache(code);
                    if (matchedLabel) matchedFromCache = true;
                }

                // 2. Se não encontrou no cache, busca no backend priorizando lookup indexado por ID
                if (!matchedLabel) {
                    const isNumeric = /^\d+$/.test(code);
                    const idMatch = !isNumeric ? code.match(/^(\d+)[uU]/) : null;
                    const targetId = isNumeric ? code : (idMatch ? idMatch[1] : null);
                    
                    // Tentar por ID primeiro (funciona em 1 único request tanto para número puro quanto para formato "1791U...", inclusive recicladas)
                    if (targetId) {
                        try {
                            const res = await app.apiRequest(`/api/labels?ids=${targetId}&view=montagem`);
                            if (res.ok) {
                                const data = await res.json();
                                if (data && data.length > 0) matchedLabel = data[0];
                            }
                        } catch(e) {}
                    }
                    
                    // Se não encontrou por ID, tentar por código exato
                    if (!matchedLabel) {
                        try {
                            const res = await app.apiRequest(`/api/labels?exact_code=${encodeURIComponent(code)}&view=montagem`);
                            if (res.ok) {
                                const data = await res.json();
                                if (data && data.length > 0) matchedLabel = data[0];
                            }
                        } catch(e) {}
                    }
                    
                    // Adicionar ao cache O(1) para próximas leituras
                    if (matchedLabel) {
                        this._upsertLabelCache(matchedLabel);
                    }
                }

                // 3. Cache pode estar desatualizado: se o cache diz 'montada' ou 'consumida'/'desfeita',
                // reconfirmar no backend antes de rejeitar (a etiqueta pode ter sido liberada, reciclada ou auditada após o prefetch)
                const isOwnSessionLabel = (lbl) => !!(this._sessionLabelIds && this._sessionLabelIds.has(String(lbl.id)));
                const cachedSt = matchedLabel && matchedLabel.status ? String(matchedLabel.status).toLowerCase().trim() : '';
                if (matchedLabel && matchedFromCache && (cachedSt === 'montada' || cachedSt === 'consumida' || cachedSt === 'desfeita') && !isOwnSessionLabel(matchedLabel)) {
                    try {
                        const res = await app.apiRequest(`/api/labels?ids=${encodeURIComponent(matchedLabel.id)}&view=montagem`);
                        if (res.ok) {
                            const data = await res.json();
                            if (Array.isArray(data) && data.length > 0) {
                                const fresh = data[0];
                                this._upsertLabelCache(fresh);
                                matchedLabel = fresh;
                            }
                        }
                    } catch(e) {}
                }

                if (matchedLabel) {
                    const realStatus = matchedLabel.status ? String(matchedLabel.status).toLowerCase().trim() : '';
                    if (this.scannedLabels.some(l => String(l.id) === String(matchedLabel.id))) {
                        if (rawCodes.length === 1) {
                            this.playWarningBeep();
                            this.showErrorPopup(`A etiqueta #${matchedLabel.id} já foi adicionada!`);
                        }
                    } else if (realStatus === 'montada' && !isOwnSessionLabel(matchedLabel)) {
                        if (rawCodes.length === 1) {
                            this.playMontadaBeep();
                            this.showErrorPopup(`Etiqueta #${matchedLabel.id} já montada em outro troco!`);
                        }
                    } else if ((realStatus === 'consumida' || realStatus === 'desfeita') && !isOwnSessionLabel(matchedLabel)) {
                        if (rawCodes.length === 1) {
                            this.playErrorBeep();
                            this.showErrorPopup(`Etiqueta #${matchedLabel.id} (${matchedLabel.note_type}) está CONSUMIDA / fora do cofre! Confira o código.`);
                        }
                    } else {
                        // Vacina contra erro de digitação manual (sem QR Code) em pacotes que possuem QR Code (Tipo 2, 5, 10, Bloco)
                        const normNoteType = String(matchedLabel.note_type || '').toLowerCase().trim();
                        const isQrBlockType = ['2', '5', '10', 'bloco'].includes(normNoteType);
                        const typedExactFullCode = matchedLabel.code && String(code).trim().toLowerCase() === String(matchedLabel.code).trim().toLowerCase();
                        if (rawCodes.length === 1 && isQrBlockType && !typedExactFullCode && !isOwnSessionLabel(matchedLabel)) {
                            this.playWarningBeep();
                            const typeLabel = normNoteType === 'bloco' ? 'Bloco (250)' : `Tipo ${normNoteType}`;
                            const confirmedManual = confirm(
                                `⚠️ Digitação manual sem leitura do QR Code!\n\n` +
                                `• Etiqueta encontrada: #${matchedLabel.id} (${matchedLabel.code || '-'})\n` +
                                `• Tipo do pacote: ${typeLabel}\n\n` +
                                `Confirma que o pacote físico em mãos é realmente o #${matchedLabel.id} (${typeLabel})?`
                            );
                            const scannerInp = document.getElementById('montagemScannerInput');
                            if (scannerInp) scannerInp.focus();
                            if (!confirmedManual) {
                                continue;
                            }
                        }

                        // Assinalar a etiqueta à caixa atualmente aberta
                        // Fazer uma cópia para não alterar o cache original
                        const newLabel = { ...matchedLabel };
                        newLabel.box = this.boxCount + 1;
                        newLabel.scannedByQR = isQR;
                        newLabel.scannedAt = new Date().toLocaleString('pt-BR');
                        
                        this.scannedLabels.unshift(newLabel);
                        const valor = dashboard.getLabelValue(newLabel.note_type);
                        this.totalValue += valor;

                        // Exibir o popup IMEDIATAMENTE antes da síntese de voz e da reconstrução da tabela
                        this.showBlockPopup(newLabel);
                        this.playTypeBeep(matchedLabel.note_type);
                        this.updateTable();
                        setTimeout(() => this.checkMetaAfterScan(newLabel.note_type), 1500);
                    }
                } else {
                    if (rawCodes.length === 1) {
                        this.playErrorBeep();
                        this.showErrorPopup(`Etiqueta não encontrada: ${app.escapeHtml(code)}`);
                    }
                }
            } catch (error) {
                console.error('Erro ao processar leitura do código:', code, error);
            }
        }
    },

    showBlockPopup(matchedLabel) {
        const noteType = matchedLabel.note_type || 'Desconhecido';
        const code = matchedLabel.code || matchedLabel.id || '';
        
        let bgColor = '#3498db'; // Default blue
        const t = noteType.toLowerCase();
        
        if (t === '2' || t.includes('tipo 2')) bgColor = '#3498db';
        else if (t === '5' || t.includes('tipo 5')) bgColor = '#9b59b6';
        else if (t === '10' || t.includes('tipo 10')) bgColor = '#722f37';
        else if (t.includes('bloco') || t.includes('bloquinho')) bgColor = '#e67e22';
        else if (t === 'moedas_miudas' || (t.includes('moeda') && t.includes('miuda'))) bgColor = '#2ecc71';
        else if (t === 'moedas' || t.includes('moeda')) bgColor = '#f1c40f';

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
        
        // Forçar reflow para ativar a transição
        void popup.offsetWidth;
        
        popup.style.opacity = '1';
        popup.style.transform = 'translateY(0) scale(1)';
        
        setTimeout(() => {
            popup.style.opacity = '0';
            popup.style.transform = 'translateY(-20px) scale(0.9)';
            popup.style.marginBottom = `-${popup.offsetHeight}px`; // Encolhe o espaco para o toast de cima descer suave
            setTimeout(() => {
                if (popup.parentNode) popup.parentNode.removeChild(popup);
            }, 400);
        }, 10000);
    },

    checkMetaAfterScan(noteType) {
        if (!this.previsaoMeta) return;
        
        let metaForType = null;
        for (const m of this.previsaoMeta) {
            let t = m.tipo.replace('Nota ', '').toLowerCase();
            if (t === 'bloquinho') t = 'bloco';
            const isMoedaLabel = (noteType.toLowerCase() === 'moedas');
            if (isMoedaLabel && t.startsWith('moeda') && !t.includes('miudas')) {
                metaForType = m; break;
            } else if (noteType.toLowerCase() === t || noteType.toLowerCase() === m.tipo.toLowerCase()) {
                metaForType = m; break;
            }
        }

        if (!metaForType) return;

        const qtdAtual = this.scannedLabels.filter(l => {
            const tipoLabel = String(l.note_type).toLowerCase();
            let tipoMeta = metaForType.tipo.replace('Nota ', '').toLowerCase();
            if (tipoMeta === 'bloquinho') tipoMeta = 'bloco';
            if (tipoLabel === 'moedas' && tipoMeta.startsWith('moeda') && !tipoMeta.includes('miudas')) return true;
            return tipoLabel === tipoMeta || tipoLabel === metaForType.tipo.toLowerCase();
        }).length;

        const metaAlvo = parseFloat(metaForType.blocos) || 0;
        
        if (metaAlvo > 0) {
            if (qtdAtual === metaAlvo) {
                this.speak('concluída');
            } else if (qtdAtual > metaAlvo) {
                this.speak('ultrapassou');
            }
        }
    },

    showMetaPopup(tipo, message, color, icone) {
        // Remover popups anteriores se existirem
        const existingPopups = document.querySelectorAll('.meta-popup-alert');
        existingPopups.forEach(p => p.remove());

        const popup = document.createElement('div');
        popup.className = 'meta-popup-alert';
        popup.innerHTML = `<div style="font-size: 2rem; margin-bottom: 0.2rem;">${icone}</div><strong>${tipo}</strong><br><span style="font-size: 1.2rem;">${message}</span>`;
        popup.style.position = 'fixed';
        popup.style.top = '-120px';
        popup.style.left = '50%';
        popup.style.transform = 'translateX(-50%)';
        popup.style.backgroundColor = color;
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
            popup.style.top = '-120px';
            setTimeout(() => {
                if (popup.parentNode) popup.parentNode.removeChild(popup);
            }, 600);
        }, 5000);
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

    // Voz diferenciada por tipo de etiqueta
    playTypeBeep(noteType) {
        const t = String(noteType).toLowerCase();
        let texto = '';

        if (t === '2') {
            texto = '2';
        } else if (t === '5') {
            texto = '5';
        } else if (t === '10') {
            texto = '10';
        } else if (t === 'bloco') {
            texto = 'Bloco';
        } else if (t === 'moedas') {
            texto = 'Moedas';
        } else if (t === 'moedas_miudas' || t === 'moedas miudas') {
            texto = 'Moedas Miúdas';
        } else {
            texto = noteType;
        }

        this.speak(texto);
    },

    // Síntese de voz assíncrona (não bloqueia a pintura do popup na thread principal)
    speak(texto) {
        setTimeout(() => {
            try {
                if (!window.speechSynthesis) {
                    this.playBeep();
                    return;
                }

                // Cancelar fala anterior se ainda estiver falando
                window.speechSynthesis.cancel();

                const utterance = new SpeechSynthesisUtterance(texto);
                utterance.lang = 'pt-BR';
                utterance.rate = 1.2; // um pouco mais rápido para não atrasar
                utterance.pitch = 1.0;
                utterance.volume = 1.0;

                // Usar voz em português em cache para evitar getVoices() repetido a cada leitura
                if (!this._ptVoice) {
                    const voices = window.speechSynthesis.getVoices();
                    if (voices && voices.length > 0) {
                        this._ptVoice = voices.find(v => v.lang && v.lang.startsWith('pt')) || null;
                    }
                }
                if (this._ptVoice) utterance.voice = this._ptVoice;

                window.speechSynthesis.speak(utterance);
            } catch (e) {
                this.playBeep();
            }
        }, 0);
    },

    playWarningBeep() {
        try {
            const ctx = this._getAudioContext();
            if (!ctx) return;
            
            const playTone = (time, freq, duration) => {
                const osc = ctx.createOscillator();
                const gainNode = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, time);
                
                gainNode.gain.setValueAtTime(0.15, time);
                gainNode.gain.exponentialRampToValueAtTime(0.001, time + duration);
                
                osc.connect(gainNode);
                gainNode.connect(ctx.destination);
                
                osc.start(time);
                osc.stop(time + duration);
            };

            const now = ctx.currentTime;
            playTone(now, 1200, 0.1);
            playTone(now + 0.12, 1500, 0.1);
            playTone(now + 0.24, 1500, 0.15);
        } catch (e) {
            // fallback
        }
    },

    // Som distinto para etiqueta já montada em outro troco — tom grave pulsante (buzz)
    playMontadaBeep() {
        try {
            const ctx = this._getAudioContext();
            if (!ctx) return;
            
            const playTone = (time, freq, duration, type = 'square') => {
                const osc = ctx.createOscillator();
                const gainNode = ctx.createGain();
                osc.type = type;
                osc.frequency.setValueAtTime(freq, time);
                
                gainNode.gain.setValueAtTime(0.18, time);
                gainNode.gain.exponentialRampToValueAtTime(0.001, time + duration);
                
                osc.connect(gainNode);
                gainNode.connect(ctx.destination);
                
                osc.start(time);
                osc.stop(time + duration);
            };

            const now = ctx.currentTime;
            // 3 pulsos graves rápidos — claramente diferente do warning agudo
            playTone(now, 350, 0.12);
            playTone(now + 0.18, 250, 0.12);
            playTone(now + 0.36, 180, 0.25);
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
            playTone(now, 300, 0.15);
            playTone(now + 0.2, 150, 0.25);
        } catch (e) {
            // fallback
        }
    },

    playSuccessBeep() {
        try {
            const ctx = this._getAudioContext();
            if (!ctx) return;
            
            const playTone = (time, freq, duration, type = 'sine') => {
                const osc = ctx.createOscillator();
                const gainNode = ctx.createGain();
                osc.type = type;
                osc.frequency.setValueAtTime(freq, time);
                
                gainNode.gain.setValueAtTime(0.1, time);
                gainNode.gain.exponentialRampToValueAtTime(0.001, time + duration);
                
                osc.connect(gainNode);
                gainNode.connect(ctx.destination);
                
                osc.start(time);
                osc.stop(time + duration);
            };

            const now = ctx.currentTime;
            // Arpejo de sucesso
            playTone(now, 523.25, 0.15); // C5
            playTone(now + 0.15, 659.25, 0.15); // E5
            playTone(now + 0.3, 783.99, 0.3); // G5
        } catch (e) {
            // fallback silencioso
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

    removeLabel(id) {
        const index = this.scannedLabels.findIndex(l => String(l.id) === String(id));
        if (index > -1) {
            const label = this.scannedLabels[index];
            this.totalValue -= dashboard.getLabelValue(label.note_type);
            this.scannedLabels.splice(index, 1);
            this.updateTable();
        }
    },

    reprintLabel(id) {
        const label = this.scannedLabels.find(l => String(l.id) === String(id));
        if (label) {
            if (typeof labelEditor !== 'undefined' && labelEditor.printLabel) {
                labelEditor.printLabel(label);
            } else {
                alert('Módulo de impressão não carregado.');
            }
        }
    },

    calculateBoxTotals() {
        const totals = {};
        let openBoxTotal = 0;

        this.scannedLabels.forEach(l => {
            const val = dashboard.getLabelValue(l.note_type);
            if (l.box && l.box <= this.boxCount) {
                totals[l.box] = (totals[l.box] || 0) + val;
            } else {
                openBoxTotal += val;
            }
        });
        
        this.looseChangeEntries.forEach(e => {
            if (e.box && e.box <= this.boxCount) {
                totals[e.box] = (totals[e.box] || 0) + e.value;
            } else {
                openBoxTotal += e.value;
            }
        });

        const boxData = [];
        for (let i = 1; i <= this.boxCount; i++) {
            boxData.push({ box: i, subtotal: totals[i] || 0 });
        }

        return { boxData, openBoxTotal };
    },

    async fecharCaixa() {
        const { openBoxTotal } = this.calculateBoxTotals();
        
        if (openBoxTotal === 0) {
            alert('Não há valor lido na caixa atual para fechar.');
            return;
        }

        if (!this.eventName) {
            const name = prompt("Digite o nome do evento (obrigatório para salvar progresso):");
            if (!name) return;
            this.eventName = name;
            const inputName = document.getElementById('montagemEventName');
            if (inputName) inputName.value = name;
        }

        // Temporarily increment boxCount to save the state correctly
        this.boxCount++;
        
        // Atribuir o número da caixa às etiquetas e trocos avulsos que estão "abertas"
        const newBoxNumber = this.boxCount;
        this.scannedLabels.forEach(l => {
            if (!l.box || l.box > this.boxCount) {
                l.box = newBoxNumber;
            }
        });
        this.looseChangeEntries.forEach(e => {
            if (!e.box || e.box > this.boxCount) {
                e.box = newBoxNumber;
            }
        });
        
        const btn = document.getElementById('btnFecharCaixa');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '⏳ Fechando...';
        }
        
        app.showLoading('Fechando caixa e gerando etiqueta...');
        await new Promise(r => setTimeout(r, 150));
        
        try {
            await this.salvarMontagem('parcial', false);
        } catch (e) {
            // Reverter: remover box das etiquetas que acabamos de atribuir
            this.scannedLabels.forEach(l => {
                if (l.box === newBoxNumber) delete l.box;
            });
            this.looseChangeEntries.forEach(entry => {
                if (entry.box === newBoxNumber) delete entry.box;
            });
            this.boxCount--; // Revert if failed
            app.hideLoading();
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '📦 Fechar Caixa';
            }
            alert('Erro ao salvar progresso parcial: ' + e.message);
            return;
        }

        this.updateTable();
        
        // Disparar impressão da etiqueta de caixa automaticamente
        this.printBoxLabel(this.eventName, this.boxCount, openBoxTotal);

        app.hideLoading();
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '📦 Fechar Caixa';
        }
        
        setTimeout(() => {
            alert(`📦 Caixa ${this.boxCount} fechada com sucesso e salva como rascunho!\nContinue bipando para a próxima caixa ou conclua a montagem.`);
            
            // Retornar o foco ao scanner
            const input = document.getElementById('montagemScannerInput');
            if (input) input.focus();
        }, 100);
    },

    abrirCaixa() {
        if (this.boxCount <= 0) {
            alert('Não há caixas fechadas para reabrir.');
            return;
        }

        const currentOpenBox = this.boxCount + 1;
        const labelsInOpenBox = this.scannedLabels.filter(l => !l.box || l.box === currentOpenBox).length;
        if (labelsInOpenBox > 0) {
            alert('Você já possui etiquetas na caixa atual (aberta).\n\nFeche a caixa atual primeiro antes de reabrir uma caixa anterior para não misturar as etiquetas!');
            return;
        }

        let boxToReopen = this.boxCount;
        if (this.boxCount > 1) {
            const inputVal = prompt(`Qual caixa deseja reabrir? (1 a ${this.boxCount})`, this.boxCount);
            if (inputVal === null) return;
            boxToReopen = parseInt(inputVal, 10);
            if (isNaN(boxToReopen) || boxToReopen < 1 || boxToReopen > this.boxCount) {
                alert('Número de caixa inválido.');
                return;
            }
        } else {
            if (!confirm(`Deseja reabrir a Caixa 1? As etiquetas dessa caixa ficarão como "Aberta" novamente.`)) return;
        }

        // Remover "box" das etiquetas e re-numerar
        this.scannedLabels.forEach(l => {
            if (l.box === boxToReopen) {
                delete l.box;
            } else if (l.box > boxToReopen) {
                l.box -= 1;
            }
        });
        
        this.looseChangeEntries.forEach(e => {
            if (e.box === boxToReopen) {
                delete e.box;
            } else if (e.box > boxToReopen) {
                e.box -= 1;
            }
        });

        this.boxCount--;
        this.updateTable();

        alert(`📦 Caixa ${boxToReopen} reaberta com sucesso! As etiquetas dessa caixa agora estão na caixa aberta.`);

        const input = document.getElementById('montagemScannerInput');
        if (input) input.focus();
    },

    printBoxLabel(eventName, boxNumber, subtotal) {
        const printWindow = window.open('', '', 'width=600,height=400');
        if (!printWindow) {
            console.warn('Popup blocked. Please allow popups for this site.');
            return;
        }

        printWindow.document.write('<html><body><h2>Gerando etiqueta da caixa, aguarde...</h2></body></html>');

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
        this._drawMultilineEventName(ctx, eventName, widthPx, heightPx, heightPx * 0.22);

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

        // Número da caixa (Canto inferior direito, menor)
        ctx.textAlign = 'right';
        ctx.font = 'bold 30px Arial';
        ctx.fillStyle = '#000000';
        const numStr = String(boxNumber).padStart(2, '0');
        ctx.fillText(numStr, widthPx - 8, heightPx * 0.90);

        // Produtor (Cabeçalho lateral direita)
        if (this.editingClientName) {
            ctx.textAlign = 'right';
            ctx.font = '10px Arial';
            ctx.fillStyle = '#000000';
            let cName = this.editingClientName;
            if (ctx.measureText(cName).width > (widthPx - 16)) {
                cName = cName.substring(0, 20) + '...';
            }
            ctx.fillText(cName, widthPx - 4, heightPx * 0.03);
        }

        const dataUrl = canvas.toDataURL('image/jpeg', 0.6);

        printWindow.document.open();
        printWindow.document.write(`
            <html>
                <head>
                    <title>Imprimir Etiqueta da Caixa</title>
                    <style>
                        body { display: flex; flex-direction: column; justify-content: flex-start; align-items: center; margin: 0; background-color: #f0f0f0; }
                        img { border: 1px solid #ccc; max-width: 100%; box-shadow: 0 4px 6px rgba(0,0,0,0.1); width: 57mm; height: 57mm; }
                        @media print { 
                            body { display: block; background: none; margin: 0; padding: 0; } 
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

    // Etiqueta de total: mostra evento + caixa X / total de caixas
    printBoxTotalLabel(eventName, boxNumber, totalBoxes) {
        const printWindow = window.open('', '', 'width=600,height=400');
        if (!printWindow) {
            console.warn('Popup blocked. Please allow popups for this site.');
            return;
        }

        printWindow.document.write('<html><body><h2>Gerando etiqueta, aguarde...</h2></body></html>');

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
        ctx.textAlign = 'center';

        // Nome do Evento (Topo, com quebra de linha)
        this._drawMultilineEventName(ctx, eventName, widthPx, heightPx, heightPx * 0.25);

        // Número da caixa / total (centro, grande)
        const boxStr = String(boxNumber).padStart(2, '0');
        const totalStr = String(totalBoxes).padStart(2, '0');
        const boxText = `${boxStr} / ${totalStr}`;
        ctx.font = 'bold 52px Arial';
        if (ctx.measureText(boxText).width > widthPx - 16) {
            ctx.font = 'bold 42px Arial';
        }
        ctx.fillText(boxText, widthPx / 2, heightPx * 0.55);

        // Produtor (Cabeçalho lateral direita)
        if (this.editingClientName) {
            ctx.textAlign = 'right';
            ctx.font = '10px Arial';
            ctx.fillStyle = '#000000';
            let cName = this.editingClientName;
            if (ctx.measureText(cName).width > widthPx - 16) {
                cName = cName.substring(0, 20) + '...';
            }
            ctx.fillText(cName, widthPx - 4, heightPx * 0.03);
        }

        const dataUrl = canvas.toDataURL('image/jpeg', 0.6);

        printWindow.document.open();
        printWindow.document.write(`
            <html>
                <head>
                    <title>Etiqueta Total de Caixa</title>
                    <style>
                        body { display: flex; flex-direction: column; justify-content: flex-start; align-items: center; margin: 0; background-color: #f0f0f0; }
                        img { border: 1px solid #ccc; max-width: 100%; box-shadow: 0 4px 6px rgba(0,0,0,0.1); width: 57mm; height: 57mm; }
                        @media print { 
                            body { display: block; background: none; margin: 0; padding: 0; } 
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
                    <\/script>
                </body>
            </html>
        `);
        printWindow.document.close();
    },

    // Reimprimir etiquetas de total (XX/YY) de uma montagem do histórico
    reprintTotalLabels(assemblyId) {
        const a = this.historyData.find(x => String(x.id) === String(assemblyId));
        if (!a) return alert('Montagem não encontrada.');

        const totalBoxes = a.box_count || 0;
        if (totalBoxes === 0) return alert('Esta montagem não possui caixas.');

        if (!confirm(`Reimprimir ${totalBoxes} etiqueta(s) de total (XX/${String(totalBoxes).padStart(2,'0')}) para "${a.event_name}"?`)) return;

        // Gerar todas as etiquetas e imprimir em uma única janela
        const mmToPx = mm => Math.round(mm * 96 / 25.4);
        const widthPx = mmToPx(57);
        const heightPx = mmToPx(57);
        const images = [];

        for (let i = 1; i <= totalBoxes; i++) {
            const canvas = document.createElement('canvas');
            canvas.width = widthPx;
            canvas.height = heightPx;
            const ctx = canvas.getContext('2d');

            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, widthPx, heightPx);
            ctx.fillStyle = '#000000';
            ctx.textBaseline = 'middle';
            ctx.textAlign = 'center';

            // Nome do Evento (Topo, centralizado)
            ctx.textAlign = 'center';
            this._drawMultilineEventName(ctx, a.event_name, widthPx, heightPx, heightPx * 0.25);

            const boxStr = String(i).padStart(2, '0');
            const totalStr = String(totalBoxes).padStart(2, '0');
            const boxText = `${boxStr} / ${totalStr}`;
            ctx.font = 'bold 52px Arial';
            if (ctx.measureText(boxText).width > widthPx - 16) {
                ctx.font = 'bold 42px Arial';
            }
            ctx.fillText(boxText, widthPx / 2, heightPx * 0.55);

            // Date and time removed as requested

            images.push(canvas.toDataURL('image/jpeg', 0.6));
        }

        this._openPrintWindow(images, `Reimprimir Total - ${a.event_name}`);
    },

    // Reimprimir etiquetas de subtotal (valor) de uma montagem do histórico
    reprintSubtotalLabels(assemblyId) {
        const a = this.historyData.find(x => String(x.id) === String(assemblyId));
        if (!a) return alert('Montagem não encontrada.');

        let boxDataArray = [];
        try { boxDataArray = JSON.parse(a.box_data || '[]'); } catch(e) {}
        if (boxDataArray.length === 0) return alert('Esta montagem não possui dados de caixas.');

        if (!confirm(`Reimprimir ${boxDataArray.length} etiqueta(s) de subtotal para "${a.event_name}"?`)) return;

        // Gerar todas as etiquetas e imprimir em uma única janela
        const mmToPx = mm => Math.round(mm * 96 / 25.4);
        const widthPx = mmToPx(57);
        const heightPx = mmToPx(57);
        const images = [];

        boxDataArray.forEach(b => {
            const canvas = document.createElement('canvas');
            canvas.width = widthPx;
            canvas.height = heightPx;
            const ctx = canvas.getContext('2d');

            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, widthPx, heightPx);
            ctx.fillStyle = '#000000';
            ctx.textBaseline = 'middle';

            // Nome do Evento (Topo, centralizado)
            ctx.textAlign = 'center';
            this._drawMultilineEventName(ctx, a.event_name, widthPx, heightPx, heightPx * 0.22);

            ctx.textAlign = 'center';
            const valueText = dashboard.formatCurrency(b.subtotal);
            let valueFontSize = 42;
            ctx.font = `bold ${valueFontSize}px Arial`;
            if (ctx.measureText(valueText).width > widthPx - 16) {
                valueFontSize = 34;
                ctx.font = `bold ${valueFontSize}px Arial`;
            }
            ctx.fillText(valueText, widthPx / 2, heightPx * 0.50);

            // Date and time removed as requested

            ctx.textAlign = 'right';
            ctx.font = 'bold 30px Arial';
            ctx.fillStyle = '#000000';
            const numStr = String(b.box).padStart(2, '0');
            ctx.fillText(numStr, widthPx - 8, heightPx * 0.90);

            images.push(canvas.toDataURL('image/jpeg', 0.6));
        });

        this._openPrintWindow(images, `Reimprimir Subtotal - ${a.event_name}`);
    },

    // Abrir uma única janela de impressão com múltiplas etiquetas
    _openPrintWindow(images, title) {
        const printWindow = window.open('', '', 'width=600,height=800');
        if (!printWindow) {
            alert('Popup bloqueado! Permita popups para este site e tente novamente.');
            return;
        }

        const imagesHtml = images.map(src => `<img src="${src}" />`).join('<div class="page-break"></div>');

        printWindow.document.open();
        printWindow.document.write(`
            <html>
                <head>
                    <title>${title}</title>
                    <style>
                        body { display: flex; flex-direction: column; align-items: center; margin: 0; padding: 10px; background-color: #f0f0f0; gap: 10px; }
                        img { border: 1px solid #ccc; box-shadow: 0 4px 6px rgba(0,0,0,0.1); width: 57mm; height: 57mm; }
                        .page-break { width: 100%; border-bottom: 1px dashed #999; margin: 5px 0; }
                        @media print {
                            @page { margin: 0; }
                            body { display: block; background: none; margin: 0; padding: 0; gap: 0; }
                            img { border: none; box-shadow: none; margin: 0; padding: 0; max-width: none; display: block; width: 57mm; height: 57mm; }
                            .page-break { border: none; margin: 0; page-break-after: always; }
                        }
                    </style>
                </head>
                <body>
                    ${imagesHtml}
                    <script>
                        window.onload = function() {
                            setTimeout(function() { window.print(); }, 500);
                        };
                        window.onafterprint = function() { window.close(); };
                    <\/script>
                </body>
            </html>
        `);
        printWindow.document.close();
    },

    _drawMultilineEventName(ctx, eventName, widthPx, heightPx, defaultY) {
        let fontSize = 20; // 20px base para nomes normais
        ctx.font = `bold ${fontSize}px Arial`;
        let evtName = (eventName || "Evento Não Definido").replace(/[\r\n]+/g, ' ').trim();
        const maxWidth = widthPx - 10;
        
        // Se couber em 1 linha com 20px
        if (ctx.measureText(evtName).width <= maxWidth) {
            ctx.fillText(evtName, widthPx / 2, defaultY);
            return;
        }

        // Tenta com 16px
        fontSize = 16;
        ctx.font = `bold ${fontSize}px Arial`;
        if (ctx.measureText(evtName).width <= maxWidth) {
            ctx.fillText(evtName, widthPx / 2, defaultY);
            return;
        }

        // Se ainda não couber, quebra em múltiplas linhas com 16px
        const words = evtName.split(' ');
        let lines = [];
        let currentLine = words[0] || '';

        for (let i = 1; i < words.length; i++) {
            let word = words[i];
            let width = ctx.measureText(currentLine + " " + word).width;
            if (width <= maxWidth) {
                currentLine += " " + word;
            } else {
                lines.push(currentLine);
                currentLine = word;
            }
        }
        if (currentLine) {
            lines.push(currentLine);
        }

        // Se tiver mais de 3 linhas, reduz fonte para 14px e recalcula
        if (lines.length > 3) {
            fontSize = 14;
            ctx.font = `bold ${fontSize}px Arial`;
            lines = [];
            currentLine = words[0] || '';
            for (let i = 1; i < words.length; i++) {
                let word = words[i];
                let width = ctx.measureText(currentLine + " " + word).width;
                if (width <= maxWidth) {
                    currentLine += " " + word;
                } else {
                    lines.push(currentLine);
                    currentLine = word;
                }
            }
            if (currentLine) {
                lines.push(currentLine);
            }
        }

        // Desenhar as linhas centralizadas verticalmente em torno do defaultY
        const lineHeight = fontSize + 4;
        const totalHeight = lines.length * lineHeight;
        let startY = defaultY - (totalHeight / 2) + (lineHeight / 2);

        lines.forEach((line, index) => {
            // Última proteção contra overflow de uma única palavra muito grande
            let textToDraw = line;
            if (ctx.measureText(textToDraw).width > maxWidth) {
                while (textToDraw.length > 0 && ctx.measureText(textToDraw + '...').width > maxWidth) {
                    textToDraw = textToDraw.slice(0, -1);
                }
                textToDraw = textToDraw.trim() + '...';
            }
            ctx.fillText(textToDraw, widthPx / 2, startY + (index * lineHeight));
        });
    },


    getLooseChangeTotal() {
        return this.looseChangeEntries
            .filter(e => !e.isLoaded)
            .reduce((sum, e) => sum + (parseFloat(e.value) || 0), 0);
    },

    addLooseChange() {
        const input = document.getElementById('montagemTrocoAvulsoInput');
        if (!input) return;
        const value = parseFloat(input.value);
        if (!value || value <= 0) {
            alert('Digite um valor maior que zero.');
            return;
        }
        this.looseChangeEntries.push({ id: this._lcNextId++, value: value, isLoaded: false, box: this.boxCount + 1 });
        input.value = '';
        input.focus();
        this.renderLooseChangeEntries();
        this.updateTable();
    },

    removeLooseChange(entryId) {
        const idx = this.looseChangeEntries.findIndex(e => e.id === entryId);
        if (idx > -1) {
            const entry = this.looseChangeEntries[idx];
            if (entry.isLoaded) {
                alert('Este valor já foi salvo anteriormente e não pode ser removido.');
                return;
            }
            if (entry.box && entry.box <= this.boxCount) {
                alert('Este Troco Avulso pertence a uma caixa já fechada. Reabra a caixa para removê-lo.');
                return;
            }
            this.looseChangeEntries.splice(idx, 1);
            this.renderLooseChangeEntries();
            this.updateTable();
        }
    },

    renderLooseChangeEntries() {
        const container = document.getElementById('montagemLooseChangeInputs');
        if (!container) return;
        const newEntries = this.looseChangeEntries.filter(e => !e.isLoaded);
        if (newEntries.length === 0) {
            container.innerHTML = '';
            return;
        }
        let html = '';
        newEntries.forEach(e => {
            const boxLabel = e.box ? ` <span style="color: var(--text-muted); font-size: 0.75rem;">(Caixa ${e.box > this.boxCount ? 'Aberta' : e.box})</span>` : '';
            html += `<div style="display: flex; align-items: center; justify-content: center; gap: 0.5rem; padding: 0.25rem 0.4rem; background: var(--bg-card); border-radius: 6px; border-left: 3px solid var(--warning-color); font-size: 0.85rem; margin-bottom: 0.2rem;">`;
            html += `<span>&#128176; <strong>${dashboard.formatCurrency(e.value)}</strong>${boxLabel}</span>`;
            html += `<button class="btn btn-error" style="padding: 0.15rem 0.4rem; font-size: 0.75rem; line-height: 1;" onclick="montagem.removeLooseChange(${e.id})" title="Remover">&#10060;</button>`;
            html += `</div>`;
        });
        container.innerHTML = html;
    },

    updateTable() {
        const totalLooseChange = this.getLooseChangeTotal();
        const finalTotal = this.totalValue + totalLooseChange;

        document.getElementById('montagemCount').textContent = this.scannedLabels.length;
        document.getElementById('montagemTotalValue').textContent = dashboard.formatCurrency(finalTotal);
        document.getElementById('montagemBoxCount').textContent = this.boxCount;

        // Atualizar painel de subtotais
        const { boxData, openBoxTotal } = this.calculateBoxTotals();
        const boxContainer = document.getElementById('montagemBoxTotalsContainer');
        if (boxContainer) {
            if (boxData.length === 0 && openBoxTotal === 0) {
                boxContainer.innerHTML = '<span class="text-muted" style="font-size: 0.85rem;">Subtotais aparecerão aqui ao ler etiquetas...</span>';
            } else {
                let html = '';
                boxData.forEach(b => {
                    html += `<div style="background: var(--bg-surface); padding: 0.4rem 0.8rem; border-radius: 4px; border-left: 3px solid var(--primary);">&#128230; <strong>Caixa ${b.box}</strong>: <span style="color: var(--success-color); font-weight: bold;">${dashboard.formatCurrency(b.subtotal)}</span></div>`;
                });
                if (openBoxTotal > 0 || this.scannedLabels.length > 0) {
                    html += `<div style="background: var(--bg-surface); padding: 0.4rem 0.8rem; border-radius: 4px; border-left: 3px solid var(--warning-color);">&#128230; &#128275; <strong>Caixa ${this.boxCount + 1} (Aberta)</strong>: <span style="color: var(--success-color); font-weight: bold;">${dashboard.formatCurrency(openBoxTotal)}</span></div>`;
                }
                boxContainer.innerHTML = html;
            }
        }

        const typeSummaryEl = document.getElementById('montagemTypeSummary');
        if (typeSummaryEl) {
            const typeCounts = {};
            this.scannedLabels.forEach(l => {
                const type = l.note_type || 'Desconhecido';
                if (!typeCounts[type]) typeCounts[type] = { count: 0, value: 0 };
                typeCounts[type].count++;
                typeCounts[type].value += dashboard.getLabelValue(type);
            });
            const getColor = (type) => {
                const t = String(type).toLowerCase();
                if (t === '2' || t.includes('tipo 2')) return '#3498db';
                if (t === '5' || t.includes('tipo 5')) return '#9b59b6';
                if (t === '10' || t.includes('tipo 10')) return '#722f37';
                if (t === 'moedas') return '#f1c40f';
                if (t === 'moedas miudas' || t === 'moedas miúdas' || t === 'moeda miuda') return '#2ecc71';
                if (t.includes('bloco')) return '#e67e22';
                return '#95a5a6';
            };
            const sortedTypes = Object.entries(typeCounts).sort((a, b) => b[1].value - a[1].value);
            if (sortedTypes.length > 0) {
                const searchInput = document.getElementById('montagemSearchLidas');
                const currentSearch = searchInput ? searchInput.value.toLowerCase().trim() : '';
                
                typeSummaryEl.innerHTML = sortedTypes.map(([type, data]) => {
                    const typeFilterStr = `tipo:${type}`.toLowerCase();
                    const isActive = currentSearch === typeFilterStr;
                    const shadowStyle = isActive ? `box-shadow: 0 0 0 2px var(--bg-surface), 0 0 0 4px ${getColor(type)}; border-left: 4px solid ${getColor(type)}; opacity: 1;` : `border-left: 4px solid ${getColor(type)}; opacity: 0.8;`;
                    const clickLogic = `const input = document.getElementById('montagemSearchLidas'); if (input) { if (input.value.trim().toLowerCase() === '${typeFilterStr}') { input.value = ''; } else { input.value = 'tipo:${type}'; } } if (typeof montagem !== 'undefined' && montagem.updateTable) montagem.updateTable();`;
                    
                    return `<span onclick="${clickLogic}" style="cursor:pointer; background:var(--bg-card); padding:0.3rem 0.6rem; border-radius:4px; ${shadowStyle} display:inline-flex; align-items:center; gap:0.3rem; transition: all 0.2s ease;" title="${isActive ? 'Clique para remover o filtro' : 'Clique para filtrar apenas etiquetas do tipo ' + type}">
                        <strong style="color:${getColor(type)};">Tipo ${type}</strong> = ${dashboard.formatCurrency(data.value)} <span style="color:var(--text-muted);">(${data.count})</span>
                    </span>`;
                }).join('');
            } else {
                typeSummaryEl.innerHTML = '';
            }
        }

        this.updateMetaUI();

        const tbody = document.getElementById('montagemTableBody');

        let filteredLabels = this.scannedLabels;
        const searchInput = document.getElementById('montagemSearchLidas');
        if (searchInput && searchInput.value) {
            const searchTerm = searchInput.value.toLowerCase().trim();
            if (searchTerm.startsWith('tipo:')) {
                const typeTerm = searchTerm.replace('tipo:', '').trim();
                filteredLabels = this.scannedLabels.filter(l => String(l.note_type).toLowerCase() === typeTerm);
            } else {
                filteredLabels = this.scannedLabels.filter(l => 
                    String(l.id).includes(searchTerm) || 
                    String(l.code).toLowerCase().includes(searchTerm) ||
                    String(l.note_type).toLowerCase().includes(searchTerm)
                );
            }
        }

        if (filteredLabels.length === 0) {
            tbody.innerHTML = `<tr><td colspan="4" class="text-center text-muted">Nenhuma etiqueta encontrada.</td></tr>`;
            return;
        }

        let html = '';
        filteredLabels.forEach(label => {
            const valor = dashboard.getLabelValue(label.note_type);
            const caixaBadge = label.box && label.box <= this.boxCount 
                ? `<span style="font-size: 0.7rem; background: #3498db; color: #fff; padding: 0.1rem 0.3rem; border-radius: 4px; margin-left: 0.4rem; vertical-align: middle;">Cx ${label.box}</span>`
                : `<span style="font-size: 0.7rem; background: var(--warning-color); color: #000; padding: 0.1rem 0.3rem; border-radius: 4px; margin-left: 0.4rem; vertical-align: middle;">Aberta</span>`;

            const scanIcon = label.scannedByQR 
                ? '<span style="font-size: 1.1rem;">📱</span>' 
                : '<span style="font-size: 1.1rem;">🔢</span>';

            const scanTimeStr = label.scannedAt ? `<div style="font-size: 0.7rem; color: #888; text-align: right; margin-top: 2px;">⏰ ${label.scannedAt}</div>` : '';

            html += `
                <tr style="animation: highlight 1s ease-out;">
                    <td>
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <div style="display: flex; gap: 0.5rem; align-items: center;">
                                <span style="cursor: help; font-size: 0.9rem;" title="${label.scannedByQR ? 'Lido via Leitor/QR' : 'Digitado manualmente'}">${scanIcon}</span>
                                <span><strong>#${label.id}</strong>${caixaBadge}</span>
                            </div>
                            <div style="display: flex; flex-direction: column; align-items: flex-end;">
                                <small class="text-muted" style="display: flex; align-items: center; text-align: right;">
                                    ${label.code}
                                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="cursor: pointer; margin-left: 4px; color: var(--primary);" onclick="app.copyToClipboard('${label.code}')" title="Copiar código"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                                </small>
                                ${scanTimeStr}
                            </div>
                        </div>
                    </td>
                    <td><strong>${label.note_type}</strong></td>
                    <td>${dashboard.formatCurrency(valor)}</td>
                    <td style="text-align: center; white-space: nowrap;">
                        <button class="btn btn-secondary" style="padding: 0.3rem 0.6rem; font-size: 0.8rem; margin-right: 0.25rem;" onclick="montagem.reprintLabel('${label.id}')" title="Reimprimir etiqueta"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><path d="M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2M6 14h12v8H6z"/></svg></button>
                        <button class="btn btn-error" style="padding: 0.3rem 0.6rem; font-size: 0.8rem;" onclick="montagem.removeLabel('${label.id}')" title="Remover da lista">✖</button>
                    </td>
                </tr>`;
        });

        tbody.innerHTML = html;
    },

    updateMetaUI() {
        const metaBody = document.getElementById('montagemMetaBody');
        const headerPrevistoContainer = document.getElementById('montagemHeaderPrevistoContainer');
        const headerPrevistoValue = document.getElementById('montagemHeaderPrevistoValue');

        if (!metaBody || !this.previsaoMeta) {
            if (headerPrevistoContainer) headerPrevistoContainer.classList.add('hidden');
            return;
        }

        const trocoAvulsoValor = this.getLooseChangeTotal();

        let totalPrevisto = 0;
        let html = '';
        
        let allTypesMet = true;
        let hasAnyMeta = false;
        
        this.previsaoMeta.forEach(meta => {
            totalPrevisto += (parseFloat(meta.valor) || 0);
            const metaTipo = meta.tipo || '';
            const isTrocoAvulso = metaTipo.toLowerCase() === 'moedas miudas';
            let qtdAtual = 0;
            if (isTrocoAvulso) {
                const scannedMoedasMiudasCount = this.scannedLabels.filter(l => {
                    const tipoLabel = String(l.note_type).toLowerCase();
                    return tipoLabel === 'moedas_miudas' || tipoLabel === 'moedas miudas';
                }).length;
                const scannedMoedasMiudasValue = scannedMoedasMiudasCount * (typeof dashboard !== 'undefined' ? dashboard.getLabelValue('moedas_miudas') : 10);
                qtdAtual = trocoAvulsoValor + scannedMoedasMiudasValue; 
            } else {
                qtdAtual = this.scannedLabels.filter(l => {
                    const tipoLabel = String(l.note_type).toLowerCase();
                    let tipoMeta = metaTipo.replace('Nota ', '').toLowerCase();
                    if (tipoMeta === 'bloquinho') tipoMeta = 'bloco';
                    if (tipoLabel === 'moedas' && tipoMeta.startsWith('moeda') && !tipoMeta.includes('miudas')) return true;
                    return tipoLabel === tipoMeta || tipoLabel === metaTipo.toLowerCase();
                }).length;
            }

            const metaAlvo = parseFloat(isTrocoAvulso ? meta.valor : meta.blocos) || 0;
            
            if (metaAlvo > 0) {
                hasAnyMeta = true;
                if (qtdAtual < metaAlvo) {
                    allTypesMet = false;
                }
            }
            
            let baseColorHex = '#cccccc';
            const t = meta.tipo.toLowerCase();
            if (t.includes('nota 2')) baseColorHex = '#3498db';
            else if (t.includes('nota 5')) baseColorHex = '#9b59b6';
            else if (t.includes('nota 10')) baseColorHex = '#722f37';
            else if (t.includes('bloquinho') || t.includes('bloco')) baseColorHex = '#e67e22';
            else if (t.includes('moeda') || t.includes('miuda')) baseColorHex = '#f1c40f';

            let corFundoBase = 'var(--bg-card)';
            let corBordaStatus = 'transparent';
            let icone = '⏳';
            let statusText = `Faltam ${dashboard.formatCurrency(metaAlvo - qtdAtual)}`;

            if (!isTrocoAvulso) {
                statusText = `Faltam ${metaAlvo - qtdAtual} bloco(s)`;
            }

            let bgGradient = `linear-gradient(90deg, ${baseColorHex}33 0%, ${corFundoBase} 100%)`;

            if (qtdAtual === metaAlvo && metaAlvo > 0) {
                corFundoBase = 'rgba(46, 204, 113, 0.4)'; // Verde
                corBordaStatus = 'var(--success-color)';
                icone = '✅';
                statusText = 'Meta Atingida!';
                baseColorHex = '#2ecc71';
                bgGradient = `linear-gradient(90deg, rgba(46, 204, 113, 0.5) 0%, rgba(46, 204, 113, 0.25) 100%)`;
            } else if (qtdAtual > metaAlvo && metaAlvo > 0) {
                corFundoBase = 'rgba(230, 126, 34, 0.4)'; // Laranja
                corBordaStatus = '#e67e22';
                icone = '⚠️';
                statusText = !isTrocoAvulso ? 'Passou ' + (qtdAtual - metaAlvo) + ' bloco(s)' : 'Passou ' + dashboard.formatCurrency(qtdAtual - metaAlvo);
                baseColorHex = '#e67e22';
                bgGradient = `linear-gradient(90deg, rgba(230, 126, 34, 0.5) 0%, rgba(230, 126, 34, 0.25) 100%)`;
            }

            const formatValue = (val) => isTrocoAvulso ? dashboard.formatCurrency(val) : val;

            html += `
                <div style="display: flex; justify-content: center; gap: 0.5rem; align-items: center; padding: 0.3rem 0.6rem; background: ${bgGradient}; border: 1px solid var(--border-color); border-left: 4px solid ${baseColorHex}; ${corBordaStatus !== 'transparent' ? `border-right: 4px solid ${corBordaStatus};` : ''} border-radius: 6px; margin-bottom: 0.3rem;">
                    <div style="font-weight: bold; font-size: 0.85rem; color: var(--text-primary);">${meta.tipo}</div>
                    <div style="display: flex; align-items: center; gap: 0.5rem;">
                        <span style="font-size: 0.8rem; color: var(--text-primary);">
                            Atual: <strong>${formatValue(qtdAtual)}</strong> / Meta: <strong>${formatValue(metaAlvo)}</strong> <span style="color: var(--text-muted); font-size: 0.75rem;">(${dashboard.formatCurrency(meta.valor)})</span>
                        </span>
                        <span style="font-size: 0.8rem; font-weight: bold; min-width: 100px; text-align: right;">${icone} ${statusText}</span>
                    </div>
                </div>
            `;
        });

        metaBody.innerHTML = html;

        const totalSpan = document.getElementById('montagemMetaTotal');
        if (totalSpan) {
            totalSpan.textContent = `Previsto: ${dashboard.formatCurrency(totalPrevisto)}`;
        }

        if (headerPrevistoContainer && headerPrevistoValue) {
            headerPrevistoValue.textContent = dashboard.formatCurrency(totalPrevisto);
            headerPrevistoContainer.classList.remove('hidden');
        }

        const totalObtido = this.scannedLabels.reduce((sum, l) => sum + dashboard.getLabelValue(l.note_type), 0) + trocoAvulsoValor;
        const totalAtingido = (totalObtido >= totalPrevisto && totalPrevisto > 0);
        
        this._isMetaFullyMet = (hasAnyMeta && allTypesMet) || totalAtingido;

        if (this._isMetaFullyMet && !this._metaConclusionOffered && (this.scannedLabels.length > 0 || trocoAvulsoValor > 0)) {
            this._metaConclusionOffered = true;
            setTimeout(() => {
                this._showAutoConclusionModal();
            }, 300);
        }
    },

    _showAutoConclusionModal() {
        const old = document.getElementById('montagemAutoConclusionModal');
        if (old) old.remove();

        const overlay = document.createElement('div');
        overlay.id = 'montagemAutoConclusionModal';
        overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.7);z-index:10000;display:flex;align-items:center;justify-content:center;';

        const modal = document.createElement('div');
        modal.style.cssText = 'background:var(--bg-card, #1e1e1e);border-radius:12px;padding:2rem;max-width:400px;width:90%;box-shadow:0 8px 32px rgba(0,0,0,0.5);border:1px solid var(--border-color, #333);text-align:center;';

        modal.innerHTML = `
            <div style="font-size: 3rem; margin-bottom: 1rem;">🎯</div>
            <h3 style="margin:0 0 1rem 0;color:var(--text-color, #fff);">Metas Atingidas!</h3>
            <p style="margin:0 0 1.5rem 0;color:var(--text-muted, #aaa);font-size:1rem;">
                Todas as metas e previsões estipuladas para este troco foram alcançadas ou superadas.<br><br>
                Deseja concluir a montagem agora?
            </p>
            <div style="display:flex;gap:1rem;justify-content:center;">
                <button id="montagemAutoCancel" class="btn btn-secondary" style="padding:0.6rem 1.2rem;flex:1;">Continuar Lendo</button>
                <button id="montagemAutoConfirm" class="btn btn-success" style="padding:0.6rem 1.2rem;flex:1;">Concluir Montagem</button>
            </div>
        `;

        overlay.appendChild(modal);
        document.body.appendChild(overlay);

        const confirmBtn = document.getElementById('montagemAutoConfirm');
        const cancelBtn = document.getElementById('montagemAutoCancel');

        cancelBtn.addEventListener('click', () => {
            overlay.remove();
        });

        confirmBtn.addEventListener('click', () => {
            overlay.remove();
            this.concluirMontagem();
        });

        overlay.tabIndex = -1;
        overlay.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                confirmBtn.click();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                cancelBtn.click();
            }
        });
        
        setTimeout(() => confirmBtn.focus(), 50);
    },

    async salvarMontagem(status, finalize = false) {
        const { openBoxTotal, boxData } = this.calculateBoxTotals();
        let loose_change = this.getLooseChangeTotal();

        let finalBoxCount = this.boxCount;
        let finalBoxData = [...boxData];

        if (finalize && openBoxTotal > 0) {
            finalBoxCount++;
            finalBoxData.push({
                box: finalBoxCount,
                subtotal: openBoxTotal
            });
        }

        // Ao finalizar, itens da caixa aberta recebem o número da última caixa;
        // em salvamento parcial, mantêm (this.boxCount + 1) para continuarem na caixa aberta ao retomar
        const closesOpenBox = finalize && finalBoxCount > this.boxCount;
        const openBoxNumber = closesOpenBox ? finalBoxCount : (this.boxCount + 1);
        const resolveBox = (b) => (!b || b > this.boxCount) ? openBoxNumber : b;

        const payload = {
            event_id: this.eventId,
            event_name: this.eventName,
            total_value: this.totalValue + loose_change,
            loose_change: loose_change,
            box_count: finalBoxCount,
            box_data: finalBoxData,
            scanned_labels: this.scannedLabels.map(l => ({ id: l.id, box: resolveBox(l.box) })),
            status: status
        };

        if (this.editingClientId) payload.client_id = this.editingClientId;
        if (this.editingClientName) payload.client_name = this.editingClientName;
        if (this.editingEventParameters) {
            try {
                payload.event_parameters = typeof this.editingEventParameters === 'string' ? JSON.parse(this.editingEventParameters) : this.editingEventParameters;
            } catch(e) {
                payload.event_parameters = {};
            }
        } else {
            payload.event_parameters = {};
        }

        if (this.previsaoMeta) {
            payload.event_parameters.previsaoMeta = this.previsaoMeta;
        }

        if (Array.isArray(this.manager_ids)) {
            payload.manager_ids = this.manager_ids;
            if (this.manager_ids.length > 0) {
                payload.event_parameters.manager_ids = this.manager_ids;
            } else {
                delete payload.event_parameters.manager_ids;
            }
        }

        payload.event_parameters.looseChangeEntries = this.looseChangeEntries.map(e => ({ value: e.value, box: resolveBox(e.box) }));

        const url = this.editingId ? `/api/assemblies/${this.editingId}` : '/api/assemblies';
        const method = this.editingId ? 'PUT' : 'POST';

        const response = await app.apiRequest(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            if (!this.editingId && method === 'POST') {
                const data = await response.json();
                this.editingId = data.assemblyId;
                if (data.event_id && !this.eventId) this.eventId = data.event_id;
            }
            // Sincronizar etiquetas salvas ('montada') e etiquetas removidas nesta edição ('aguardando') na sessão e no cache O(1)
            const previousSessionIds = this._sessionLabelIds ? new Set(this._sessionLabelIds) : new Set();
            const savedIds = new Set(this.scannedLabels.map(l => String(l.id)));
            const releasedIds = new Set([...previousSessionIds].filter(id => !savedIds.has(id)));
            this._sessionLabelIds = new Set(savedIds);
            if (this.labelsCache) {
                savedIds.forEach(id => {
                    const cached = this._labelsById ? this._labelsById.get(id) : this.labelsCache.find(l => String(l.id) === id);
                    if (cached) {
                        cached.status = 'montada';
                        cached.event_name = this.eventName;
                        cached.event_id = this.eventId || null;
                    }
                });
                releasedIds.forEach(id => {
                    const cached = this._labelsById ? this._labelsById.get(id) : this.labelsCache.find(l => String(l.id) === id);
                    if (cached && cached.status === 'montada') {
                        cached.status = 'aguardando';
                        cached.event_name = null;
                        cached.event_id = null;
                    }
                });
            }
            return { finalBoxCount, openBoxTotal };
        } else {
            const data = await response.json();
            throw new Error(data.error || 'Erro ao salvar montagem');
        }
    },

    async salvarParcial() {
        if (this._salvandoParcial || this._concluindo) return;

        const loose_change = this.getLooseChangeTotal();
        const hadSavedLabels = this._sessionLabelIds && this._sessionLabelIds.size > 0;

        if (this.scannedLabels.length === 0 && loose_change === 0 && !hadSavedLabels) {
            alert('Leia ao menos uma etiqueta ou adicione troco avulso para salvar a montagem parcial.');
            return;
        }

        if (!this.eventName) {
            const name = prompt('Digite o nome do evento (obrigatório para salvar a montagem parcial):');
            if (!name || !name.trim()) return;
            this.eventName = name.trim();
            const eventNameEl = document.getElementById('montagemEventName');
            if (eventNameEl) eventNameEl.textContent = this.eventName;
        }

        this._salvandoParcial = true;
        const btn = document.getElementById('btnSalvarParcialMontagem');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '⏳ Salvando...';
        }

        app.showLoading('Salvando montagem parcial...');

        try {
            await this.salvarMontagem('parcial', false);

            app.hideLoading();
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '⏸ Salvar Parcial';
            }

            this.isScanning = false;
            this._salvandoParcial = false;

            const scannerInput = document.getElementById('montagemScannerInput');
            if (scannerInput) {
                scannerInput.value = '';
                scannerInput.onkeydown = null;
                scannerInput.onkeyup = null;
                scannerInput.oninput = null;
            }

            const trocoInput = document.getElementById('montagemTrocoAvulsoInput');
            if (trocoInput) trocoInput.value = '';

            const searchInput = document.getElementById('montagemSearchLidas');
            if (searchInput) searchInput.value = '';

            document.getElementById('btnStartMontagem').classList.remove('hidden');
            document.getElementById('montagemHistoryContainer').classList.remove('hidden');
            document.getElementById('montagemContent').classList.add('hidden');

            const activeHeader = document.getElementById('montagemActiveHeader');
            if (activeHeader) activeHeader.classList.add('hidden');

            const prevHeader = document.getElementById('montagemPrevisaoHeader');
            if (prevHeader) prevHeader.classList.add('hidden');

            this.loadAssemblies();

            setTimeout(() => {
                alert('Montagem parcial salva com sucesso!');
            }, 50);
        } catch (error) {
            this._salvandoParcial = false;
            app.hideLoading();
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '⏸ Salvar Parcial';
            }
            console.error('Erro ao salvar montagem parcial:', error);
            alert('Falha ao salvar montagem parcial: ' + error.message);
        }
    },

    async concluirMontagem() {
        const loose_change = this.getLooseChangeTotal();

        if (this.scannedLabels.length === 0 && loose_change === 0) {
            alert('Leia ao menos uma etiqueta ou adicione troco avulso.');
            return;
        }

        if (!this.eventName) {
            alert('Nome do evento é obrigatório.');
            document.getElementById('montagemEventName').focus();
            return;
        }
        
        if (this.previsaoMeta && this._isMetaFullyMet === false) {
            if (!confirm('Atenção: A meta de troco (previsão) não foi atingida ou foi ultrapassada. Deseja concluir a montagem assim mesmo?')) {
                return;
            }
        }

        const { openBoxTotal } = this.calculateBoxTotals();
        let finalBoxCount = this.boxCount;
        if (openBoxTotal > 0) finalBoxCount++;

        let msg = this.editingId 
            ? `Deseja concluir a edição da montagem "${this.eventName}"?`
            : `Concluir montagem "${this.eventName}"?`;

        if (this.scannedLabels.length > 0 && loose_change > 0 && !this.editingId) {
            msg = `Concluir montagem "${this.eventName}" com ${this.scannedLabels.length} etiquetas em ${finalBoxCount} caixa(s) e ${dashboard.formatCurrency(loose_change)} de Troco Avulso?`;
        } else if (this.scannedLabels.length > 0 && !this.editingId) {
            msg = `Concluir montagem "${this.eventName}" com ${this.scannedLabels.length} etiquetas em ${finalBoxCount} caixa(s)?`;
        } else if (loose_change > 0 && !this.editingId) {
            msg = `Concluir montagem apenas com ${dashboard.formatCurrency(loose_change)} de Troco Avulso?`;
        }

        if (!confirm(msg)) return;

        if (!this.manager_ids || this.manager_ids.length === 0) {
            try {
                const managersResult = await new Promise(resolve => {
                    const overlay = document.createElement('div');
                    overlay.className = 'modal active';
                    overlay.style.zIndex = '10000'; // above everything
                    overlay.innerHTML = `
                        <div class="modal-content" style="max-width: 400px; text-align: center;">
                            <div class="modal-header">
                                <h2>Gerente(s) Responsável(is)</h2>
                            </div>
                            <div class="input-group" style="text-align: left; margin-bottom: 1rem;">
                                <label>Por favor, informe quem é o gerente do evento <strong>${this.eventName || 'Avulso'}</strong>:</label>
                                <div id="tempManagerSelect" style="width: 100%; border-radius: 4px; background: var(--bg-input);"></div>
                                <small style="color: var(--text-secondary);">Busque e clique para selecionar vários.</small>
                            </div>
                            <div style="display: flex; gap: 1rem;">
                                <button id="btnTempManagerConfirm" class="btn btn-success" style="flex: 1;">Confirmar</button>
                                <button id="btnTempManagerCancel" class="btn btn-secondary" style="flex: 1;">Cancelar</button>
                            </div>
                        </div>
                    `;
                    document.body.appendChild(overlay);

                    let selected = [];
                    if (typeof utils !== 'undefined' && typeof utils.renderManagerSelector === 'function') {
                        let targetDate = new Date();
                        if (this.editingId && this.historyData) {
                            const currentAssembly = this.historyData.find(a => String(a.id) === String(this.editingId));
                            if (currentAssembly) {
                                try {
                                    if (currentAssembly.event_parameters) {
                                        const ep = typeof currentAssembly.event_parameters === 'string' ? JSON.parse(currentAssembly.event_parameters) : currentAssembly.event_parameters;
                                        if (ep.event_date) {
                                            const parts = ep.event_date.split('-');
                                            if (parts.length === 3) targetDate = new Date(parseInt(parts[0]), parseInt(parts[1])-1, parseInt(parts[2]));
                                        }
                                    }
                                } catch(e) {}
                            }
                        }
                        const availableManagers = this.getAvailableManagersList(targetDate, this.editingId, []);
                        utils.renderManagerSelector('tempManagerSelect', [], (ids) => {
                            selected = ids;
                        }, availableManagers);
                    }

                    let finished = false;
                    const readyAt = Date.now() + 80;
                    const cleanupAndResolve = (result) => {
                        if (finished) return;
                        finished = true;
                        document.removeEventListener('keydown', onModalKeyDown);
                        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
                        resolve(result);
                    };

                    const onModalKeyDown = (e) => {
                        if (e.repeat || Date.now() < readyAt) return;
                        if (e.key === 'Enter') {
                            const mgrInput = overlay.querySelector('#tempManagerSelect input');
                            if (mgrInput && document.activeElement === mgrInput && mgrInput.value.trim() !== '') {
                                return;
                            }
                            e.preventDefault();
                            e.stopPropagation();
                            cleanupAndResolve(selected.map(id => String(id)));
                        } else if (e.key === 'Escape') {
                            e.preventDefault();
                            e.stopPropagation();
                            cleanupAndResolve(null);
                        }
                    };
                    document.addEventListener('keydown', onModalKeyDown);

                    document.getElementById('btnTempManagerConfirm').onclick = () => {
                        cleanupAndResolve(selected.map(id => String(id)));
                    };
                    
                    document.getElementById('btnTempManagerCancel').onclick = () => {
                        cleanupAndResolve(null);
                    };
                });
                
                if (!managersResult) return;
                this.manager_ids = managersResult;
            } catch (e) {
                console.error("Erro ao selecionar gerente:", e);
            }
        } // Fechamento do if (!this.manager_ids || this.manager_ids.length === 0)

        if (this._concluindo) return;
        this._concluindo = true;

        const btn = document.getElementById('btnConcluirMontagem');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '⏳ Concluindo...';
        }
        
        app.showLoading('Concluindo montagem e gerando etiquetas...');
        await new Promise(r => setTimeout(r, 150));

        try {
            const { finalBoxCount: savedBoxCount, openBoxTotal: lastBoxTotal } = await this.salvarMontagem('concluido', true);

            // Imprimir etiquetas finais (XX/YY) ...
            if (savedBoxCount > 0) {
                const mmToPx = mm => Math.round(mm * 96 / 25.4);
                const widthPx = mmToPx(57);
                const heightPx = mmToPx(57);
                const images = [];

                if (lastBoxTotal > 0) {
                    const canvasSub = document.createElement('canvas');
                    canvasSub.width = widthPx;
                    canvasSub.height = heightPx;
                    const ctxSub = canvasSub.getContext('2d');
                    ctxSub.fillStyle = '#ffffff';
                    ctxSub.fillRect(0, 0, widthPx, heightPx);
                    ctxSub.fillStyle = '#000000';
                    ctxSub.textBaseline = 'middle';
                    
                    // Nome do Evento (Topo, centralizado)
                    ctxSub.textAlign = 'center';
                    this._drawMultilineEventName(ctxSub, this.eventName, widthPx, heightPx, heightPx * 0.22);

                    // Forçar o recálculo exato do valor da caixa aberta para evitar bugs de estado
                    const exactOpenBox = this.calculateBoxTotals().openBoxTotal;
                    const valToPrint = exactOpenBox > 0 ? exactOpenBox : lastBoxTotal;

                    // Valor em destaque (centro, grande)
                    ctxSub.textAlign = 'center';
                    const valueText = dashboard.formatCurrency(valToPrint);
                    let valueFontSize = 42;
                    ctxSub.font = `bold ${valueFontSize}px Arial`;
                    if (ctxSub.measureText(valueText).width > widthPx - 16) {
                        valueFontSize = 34;
                        ctxSub.font = `bold ${valueFontSize}px Arial`;
                    }
                    ctxSub.fillText(valueText, widthPx / 2, heightPx * 0.50);

                    // Número da Caixa (canto inferior direito)
                    ctxSub.textAlign = 'right';
                    ctxSub.font = 'bold 30px Arial';
                    ctxSub.fillStyle = '#000000';
                    const numStrSub = String(savedBoxCount).padStart(2, '0');
                    ctxSub.fillText(numStrSub, widthPx - 8, heightPx * 0.90);

                    // Produtor (Cabeçalho lateral direita)
                    if (this.editingClientName) {
                        ctxSub.textAlign = 'right';
                        ctxSub.font = '10px Arial';
                        ctxSub.fillStyle = '#000000';
                        let cName = this.editingClientName;
                        if (ctxSub.measureText(cName).width > (widthPx - 16)) {
                            cName = cName.substring(0, 20) + '...';
                        }
                        ctxSub.fillText(cName, widthPx - 4, heightPx * 0.05);
                    }

                    images.push(canvasSub.toDataURL('image/jpeg', 0.6));
                }

                for (let i = 1; i <= savedBoxCount; i++) {
                    const canvas = document.createElement('canvas');
                    canvas.width = widthPx;
                    canvas.height = heightPx;
                    const ctx = canvas.getContext('2d');

                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, widthPx, heightPx);
                    ctx.fillStyle = '#000000';
                    ctx.textBaseline = 'middle';
                    ctx.textAlign = 'center';

                    // Nome do Evento (Topo, com quebra de linha)
                    this._drawMultilineEventName(ctx, this.eventName, widthPx, heightPx, heightPx * 0.25);

                    const boxStr = String(i).padStart(2, '0');
                    const totalStr = String(savedBoxCount).padStart(2, '0');
                    const boxText = `${boxStr} / ${totalStr}`;
                    ctx.font = 'bold 52px Arial';
                    if (ctx.measureText(boxText).width > widthPx - 16) {
                        ctx.font = 'bold 42px Arial';
                    }
                    ctx.fillText(boxText, widthPx / 2, heightPx * 0.55);
                    
                    // Produtor (Cabeçalho lateral direita)
                    if (this.editingClientName) {
                        ctx.textAlign = 'right';
                        ctx.font = '10px Arial';
                        ctx.fillStyle = '#000000';
                        let cName = this.editingClientName;
                        if (ctx.measureText(cName).width > widthPx - 16) {
                            cName = cName.substring(0, 20) + '...';
                        }
                        ctx.fillText(cName, widthPx - 4, heightPx * 0.03);
                    }

                    images.push(canvas.toDataURL('image/jpeg', 0.6));
                }

                app.hideLoading();
                this._openPrintWindow(images, `Etiquetas Total - ${this.eventName}`);
            }

            app.hideLoading();
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '✅ Concluir Troco';
            }
            
            setTimeout(() => {
                alert('Montagem concluída com sucesso!');
                
                this.isScanning = false;
                this._concluindo = false;
                document.getElementById('btnStartMontagem').classList.remove('hidden');
                document.getElementById('montagemHistoryContainer').classList.remove('hidden');
                document.getElementById('montagemContent').classList.add('hidden');
                
                const activeHeader = document.getElementById('montagemActiveHeader');
                if (activeHeader) activeHeader.classList.add('hidden');
                
                const prevHeader = document.getElementById('montagemPrevisaoHeader');
                if (prevHeader) prevHeader.classList.add('hidden');
                
                const searchInput = document.getElementById('montagemSearchLidas');
                if (searchInput) searchInput.value = '';
                
                this.loadAssemblies();
            }, 100);
            
        } catch (error) {
            this._concluindo = false;
            app.hideLoading();
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '✅ Concluir Troco';
            }
            console.error('Erro ao salvar montagem:', error);
            alert('Falha ao tentar concluir a montagem: ' + error.message);
        }
    },

    async updateClientSelect() {
        try {
            const res = await app.apiRequest('/api/clients');
            if (res.ok) {
                const clients = await res.json();
                const active = clients.filter(c => c.active !== 0);
                const select = document.getElementById('montagemClientSelect');
                if (select) {
                    select.innerHTML = '<option value="">Sem parceiro</option>' + 
                        active.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
                    select.value = this.editingClientId || '';
                    select.classList.remove('hidden');
                }
            }
        } catch(e) {
            console.error('Erro ao buscar clientes:', e);
        }
    },

    updateManagerSelect() {
        const containerId = 'montagemHeaderManagerSelect';
        const container = document.getElementById(containerId);
        if (!container) return;
        if (typeof utils !== 'undefined' && typeof utils.renderManagerSelector === 'function') {
            utils.renderManagerSelector(containerId, this.manager_ids || [], async (newIds) => {
                this.manager_ids = newIds;
                if (this.editingId || this.eventId) {
                    try {
                        let currentParams = {};
                        if (this.editingEventParameters) {
                            try {
                                currentParams = typeof this.editingEventParameters === 'string' 
                                    ? JSON.parse(this.editingEventParameters) 
                                    : this.editingEventParameters;
                            } catch(e) {}
                        }
                        currentParams.manager_ids = this.manager_ids;
                        this.editingEventParameters = JSON.stringify(currentParams);

                        // Se já existe uma montagem salva sendo editada, atualizar via PUT parcial;
                        // caso contrário (novo troco avulso ainda não salvo), os gerentes serão enviados no POST ao salvar/concluir.
                        if (this.editingId) {
                            await app.apiRequest(`/api/assemblies/${this.editingId}`, {
                                method: 'PUT',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    event_parameters: this.editingEventParameters,
                                    manager_ids: this.manager_ids
                                })
                            });
                            if (typeof dashboard !== 'undefined' && dashboard.loadAssemblies) {
                                dashboard.loadAssemblies();
                            }
                        }
                    } catch(e) {
                        console.error('Erro ao salvar gerentes na montagem:', e);
                    }
                }
            });
        }
    },

    async changeClient() {
        const select = document.getElementById('montagemClientSelect');
        if (!select) return;
        this.editingClientId = select.value || null;
        if (this.editingClientId) {
            this.editingClientName = select.options[select.selectedIndex].text;
        } else {
            this.editingClientName = null;
        }

        if (this.editingId) {
            try {
                await app.apiRequest(`/api/assemblies/${this.editingId}/client`, {
                    method: 'PATCH',
                    body: JSON.stringify({
                        client_id: this.editingClientId,
                        client_name: this.editingClientName
                    })
                });
                // Update history data cache
                const a = this.historyData.find(x => String(x.id) === String(this.editingId));
                if (a) {
                    a.client_id = this.editingClientId;
                    a.client_name = this.editingClientName;
                }
                this.renderAssemblies();
            } catch (e) {
                console.error('Erro ao vincular parceiro:', e);
            }
        }
    }
};

// Adicionar css pra animacao de highlight
const style = document.createElement('style');
style.innerHTML = `
@keyframes highlight {
    0% { background-color: rgba(76, 175, 80, 0.3); }
    100% { background-color: transparent; }
}
`;
document.head.appendChild(style);





