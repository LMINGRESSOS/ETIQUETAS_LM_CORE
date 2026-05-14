const montagem = {
    eventName: '',
    totalValue: 0,
    scannedLabels: [],
    isScanning: false,

    boxCount: 0,
    editingId: null,

    historyData: [],
    expandedAssemblies: new Set(),
    assemblyBoxFilter: {},  // { assemblyId: boxNumber or null }
    looseChangeEntries: [],
    initialized: false,

    init() {
        if (!this.initialized) {
            this.initialized = true;
            this.applyPresetFilter();
        } else {
            this.loadAssemblies();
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
            const dayOfWeek = today.getDay();
            const diffToWed = (dayOfWeek + 7 - 3) % 7;
            const firstDayOfWeek = new Date(today);
            firstDayOfWeek.setDate(today.getDate() - diffToWed);
            const lastDayOfWeek = new Date(firstDayOfWeek);
            lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 6);
            
            startDateEl.value = `${firstDayOfWeek.getFullYear()}-${String(firstDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(firstDayOfWeek.getDate()).padStart(2, '0')}`;
            endDateEl.value = `${lastDayOfWeek.getFullYear()}-${String(lastDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(lastDayOfWeek.getDate()).padStart(2, '0')}`;
        }
        
        this.loadAssemblies();
    },

    async loadAssemblies() {
        try {
            const params = new URLSearchParams();
            const startDate = document.getElementById('montagemFilterStartDate');
            const endDate = document.getElementById('montagemFilterEndDate');
            if (startDate && startDate.value) params.append('start_date', startDate.value);
            if (endDate && endDate.value) params.append('end_date', endDate.value);
            
            const response = await app.apiRequest('/api/assemblies?' + params.toString());
            if (response.ok) {
                this.historyData = await response.json();
                this.renderAssemblies();
            }
        } catch (error) {
            console.error('Erro ao buscar histórico de montagens:', error);
        }
    },

    addLooseChange() {
        const input = document.getElementById('montagemTrocoAvulsoInput');
        if (!input) return;
        const val = parseFloat(input.value);
        if (!val || val <= 0) { alert('Informe um valor válido.'); return; }
        this.looseChangeEntries.push(val);
        input.value = '';
        this.renderLooseChangeList();
        input.focus();
    },

    renderLooseChangeList() {
        const container = document.getElementById('montagemLooseChangeInputs');
        if (!container) return;
        if (this.looseChangeEntries.length === 0) {
            container.innerHTML = '';
            return;
        }
        let html = '';
        let total = 0;
        this.looseChangeEntries.forEach((val, idx) => {
            total += val;
            html += `<div style="display:flex; justify-content:space-between; align-items:center; padding:0.3rem 0.5rem; background:var(--bg-surface); border-radius:4px; border:1px solid var(--border-color);">
                <span>${dashboard.formatCurrency(val)}</span>
                <button class="btn btn-error" style="padding:0.1rem 0.4rem; font-size:0.75rem;" onclick="montagem.removeLooseChange(${idx})">✕</button>
            </div>`;
        });
        html += `<div style="text-align:right; font-weight:bold; margin-top:0.3rem;">Total Avulso: ${dashboard.formatCurrency(total)}</div>`;
        container.innerHTML = html;
    },

    removeLooseChange(idx) {
        this.looseChangeEntries.splice(idx, 1);
        this.renderLooseChangeList();
    },

    getLooseChangeTotal() {
        return this.looseChangeEntries.reduce((s, v) => s + v, 0);
    },

    abrirCaixa() {
        if (this.boxCount <= 0) {
            alert('Não há caixas fechadas para reabrir.');
            return;
        }
        if (!confirm(`Reabrir a Caixa ${this.boxCount}?`)) return;
        this.boxCount--;
        this.updateTable();
        const input = document.getElementById('montagemScannerInput');
        if (input) input.focus();
    },

    changeClient() {
        // Apenas armazena a seleção - será enviada no save()
    },

    toggleAssemblyExpand(e, id) {
        if (e && e.target.closest('button')) return;

        if (this.expandedAssemblies.has(id)) {
            this.expandedAssemblies.delete(id);
            delete this.assemblyBoxFilter[id];
        } else {
            this.expandedAssemblies.add(id);
        }
        this.renderAssemblies();
    },

    filterByBox(assemblyId, boxNumber) {
        if (this.assemblyBoxFilter[assemblyId] === boxNumber) {
            delete this.assemblyBoxFilter[assemblyId];
        } else {
            this.assemblyBoxFilter[assemblyId] = boxNumber;
        }
        this.renderAssemblies();
    },

    clearBoxFilter(assemblyId) {
        delete this.assemblyBoxFilter[assemblyId];
        this.renderAssemblies();
    },

    _buildLabelList(labelIds, labelDataArray, allLabels) {
        const items = [];
        labelIds.forEach(lid => {
            const actualId = typeof lid === 'object' ? lid.id : lid;
            const boxId = typeof lid === 'object' ? (lid.box || 1) : 1;

            let code = '-';
            let noteType = 'Desconhecido';
            let valor = 0;

            const enrichedLbl = labelDataArray.find(l => String(l.id) === String(actualId));
            if (enrichedLbl) {
                code = enrichedLbl.code;
                noteType = enrichedLbl.note_type;
                valor = dashboard.getLabelValue(enrichedLbl.note_type);
            } else {
                const lbl = allLabels.find(x => x.id === actualId);
                code = lbl ? lbl.code : '-';
                noteType = lbl ? lbl.note_type : 'Desconhecido';
                valor = lbl ? dashboard.getLabelValue(lbl.note_type) : 0;
            }

            items.push({ actualId, boxId, code, noteType, valor });
        });
        return items;
    },

    _renderTypeSummary(items) {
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
            { key: 'bloco', label: 'Bloco',   color: '#e67e22' }
        ];

        let html = '';
        typeConfig.forEach(tc => {
            const data = typeMap[tc.key];
            if (data && data.count > 0) {
                html += `<div style="display:inline-flex; align-items:center; gap:0.4rem; margin-right:1rem; margin-top:0.3rem; background: var(--bg-card); padding: 0.3rem 0.7rem; border-radius:6px; border-left:3px solid ${tc.color}; font-size:0.85rem;">
                    <strong>${tc.label}</strong>
                    <span style="background:${tc.color}22; color:${tc.color}; padding:0.1rem 0.4rem; border-radius:4px; font-weight:700;">${data.count}</span>
                    <span style="color:var(--text-muted);">•</span>
                    <span style="color:var(--success-color); font-weight:600;">${dashboard.formatCurrency(data.total)}</span>
                </div>`;
            }
        });

        return html;
    },

    renderAssemblies() {
        const tbody = document.getElementById('montagemHistoryTableBody');
        if (!this.historyData || this.historyData.length === 0) {
            tbody.innerHTML = '<tr><td colspan="9" class="text-center text-muted">Nenhuma montagem encontrada.</td></tr>';
            // Update counters
            const aguardandoEl = document.getElementById('montagemAguardandoCount');
            const montadosEl = document.getElementById('montagemMontadosCount');
            if (aguardandoEl) aguardandoEl.textContent = '0';
            if (montadosEl) montadosEl.textContent = '0';
            return;
        }

        // Filter by event name
        const filterEventEl = document.getElementById('montagemFilterEvent');
        const filterText = filterEventEl ? filterEventEl.value.trim().toLowerCase() : '';
        
        let filteredData = this.historyData;
        if (filterText) {
            filteredData = this.historyData.filter(a => 
                a.event_name && a.event_name.toLowerCase().includes(filterText)
            );
        }

        // Populate datalist for event name autocomplete
        const datalist = document.getElementById('montagemFilterEventList');
        if (datalist) {
            const events = [...new Set(this.historyData.map(a => a.event_name).filter(Boolean))];
            datalist.innerHTML = events.map(e => `<option value="${e}">`).join('');
        }

        // Update counters (based on all data, not filtered)
        const aguardandoEl = document.getElementById('montagemAguardandoCount');
        const montadosEl = document.getElementById('montagemMontadosCount');
        if (aguardandoEl) aguardandoEl.textContent = '0'; // Waiting logic could be added
        if (montadosEl) montadosEl.textContent = this.historyData.length;

        // Show/hide start button
        const btnStart = document.getElementById('btnStartMontagem');
        if (btnStart) btnStart.style.display = '';

        if (filteredData.length === 0) {
            tbody.innerHTML = '<tr><td colspan="9" class="text-center text-muted">Nenhuma montagem encontrada para o filtro aplicado.</td></tr>';
            return;
        }

        let html = '';
        const allLabels = dashboard.data || [];

        filteredData.forEach(a => {
            const labelIds = a.scanned_labels ? JSON.parse(a.scanned_labels) : [];
            const labelCount = labelIds.length;
            const boxes = a.box_count || 0;
            const isExpanded = this.expandedAssemblies.has(a.id);
            const activeBoxFilter = this.assemblyBoxFilter[a.id] || null;
            const photoCount = a.photo_count || 0;

            // Formatar data com quebra de linha
            let dateHtml = '-';
            if (a.created_at) {
                const d = new Date(a.created_at);
                const dia = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
                const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
                dateHtml = `${dia}<br><small style="color: var(--text-muted);">${hora}</small>`;
            }
            
            html += `
                <tr style="cursor: pointer;" onclick="montagem.toggleAssemblyExpand(event, ${a.id})">
                    <td style="white-space: nowrap;">${dateHtml}</td>
                    <td><strong>${a.event_name}</strong></td>
                    <td>${a.created_by_username || '-'}</td>
                    <td>${labelCount}</td>
                    <td>${boxes}</td>
                    <td>${photoCount > 0 ? `<span style="cursor:pointer;" onclick="event.stopPropagation(); montagem.viewPhotos(${a.id})" title="Ver fotos">📷 ${photoCount}</span>` : '<span style="color:var(--text-muted);">—</span>'}</td>
                    <td style="font-weight: bold;">${dashboard.formatCurrency(a.total_value)}</td>
                    <td><span style="color: var(--success-color);">● Montado</span></td>
                    <td style="text-align: center; white-space: nowrap;">
                        <button style="background:none; border:1px solid var(--border-color); color:var(--text-color); padding:0.25rem 0.45rem; border-radius:4px; cursor:pointer; font-size:0.78rem; margin-right:2px;" onclick="event.stopPropagation(); montagem.editAssembly(${a.id})" title="Editar">✎</button>
                        <button style="background:none; border:1px solid var(--border-color); color:var(--text-color); padding:0.25rem 0.45rem; border-radius:4px; cursor:pointer; font-size:0.78rem; margin-right:2px;" onclick="event.stopPropagation(); montagem.reprintTotalLabels(${a.id})" title="Reimprimir Total">⊞</button>
                        <button style="background:none; border:1px solid var(--border-color); color:var(--text-color); padding:0.25rem 0.45rem; border-radius:4px; cursor:pointer; font-size:0.78rem; margin-right:2px;" onclick="event.stopPropagation(); montagem.reprintSubtotalLabels(${a.id})" title="Reimprimir Subtotal">⊟</button>
                        <button style="background:none; border:1px solid var(--border-color); color:var(--text-muted); padding:0.25rem 0.45rem; border-radius:4px; cursor:pointer; font-size:0.78rem;" onclick="event.stopPropagation(); montagem.deleteAssembly(${a.id})" title="Excluir">✕</button>
                    </td>
                </tr>
            `;

            if (isExpanded) {
                const labelDataArray = a.scanned_labels_data || [];
                const allItems = this._buildLabelList(labelIds, labelDataArray, allLabels);

                // --- Resumo de Caixas (clicáveis para filtrar) ---
                if (a.box_data) {
                    try {
                        const boxDataArray = JSON.parse(a.box_data);
                        if (boxDataArray && boxDataArray.length > 0) {
                            let boxesHtml = '';

                            // Botão "Todos"
                            const allActive = !activeBoxFilter;
                            boxesHtml += `<div onclick="event.stopPropagation(); montagem.clearBoxFilter(${a.id})" style="display:inline-block; margin-right:0.5rem; margin-top:0.3rem; background: ${allActive ? 'var(--primary-color)' : 'var(--bg-card)'}; color: ${allActive ? '#fff' : 'var(--text-primary)'}; padding: 0.3rem 0.7rem; border-radius:6px; font-size:0.85rem; cursor:pointer; transition: all 0.15s ease; border: 1px solid ${allActive ? 'var(--primary-color)' : 'var(--border-color)'};">📋 <strong>Todos</strong> <span style="opacity:0.8;">(${allItems.length})</span></div>`;

                            boxDataArray.forEach(b => {
                                const isActive = activeBoxFilter === b.box;
                                const boxLabelCount = allItems.filter(i => i.boxId === b.box).length;
                                boxesHtml += `<div onclick="event.stopPropagation(); montagem.filterByBox(${a.id}, ${b.box})" style="display:inline-block; margin-right:0.5rem; margin-top:0.3rem; background: ${isActive ? 'var(--primary-color)' : 'var(--bg-card)'}; color: ${isActive ? '#fff' : 'var(--text-primary)'}; padding: 0.3rem 0.7rem; border-radius:6px; border-left:3px solid ${isActive ? '#fff' : 'var(--primary-color)'}; font-size:0.85rem; cursor:pointer; transition: all 0.15s ease; border: 1px solid ${isActive ? 'var(--primary-color)' : 'var(--border-color)'};">📦 <strong>Caixa ${b.box}</strong>: <span style="font-weight:bold;">${dashboard.formatCurrency(b.subtotal)}</span> <span style="opacity:0.7;">(${boxLabelCount})</span></div>`;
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

                // --- Resumo por tipo ---
                const itemsForSummary = activeBoxFilter ? allItems.filter(i => i.boxId === activeBoxFilter) : allItems;
                const typeSummaryHtml = this._renderTypeSummary(itemsForSummary);
                if (typeSummaryHtml) {
                    const filterLabel = activeBoxFilter ? ` — Caixa ${activeBoxFilter}` : '';
                    html += `
                        <tr class="row-sub-item" style="background-color: var(--bg-surface);">
                            <td colspan="9" style="padding: 0.5rem 1rem;">
                                <div style="margin-bottom:0.3rem;"><strong style="font-size:0.85rem; color:var(--text-muted);">Quantidade por Tipo${filterLabel}:</strong></div>
                                ${typeSummaryHtml}
                            </td>
                        </tr>
                    `;
                }

                // --- Lista de etiquetas (filtrada se aplicável) ---
                if (labelCount > 0) {
                    const filteredItems = activeBoxFilter ? allItems.filter(i => i.boxId === activeBoxFilter) : allItems;

                    if (filteredItems.length === 0 && activeBoxFilter) {
                        html += `
                            <tr class="row-sub-item" style="background-color: var(--bg-secondary);">
                                <td colspan="9" class="text-center text-muted" style="padding: 1rem;">Nenhuma etiqueta na Caixa ${activeBoxFilter}.</td>
                            </tr>
                        `;
                    }

                    filteredItems.forEach(item => {
                        html += `
                            <tr class="row-sub-item" style="background-color: var(--bg-secondary);">
                                <td colspan="3"><span style="display:inline-block; width: 1.5rem; text-align: right; margin-right: 0.5rem; color: var(--text-muted);">↳</span><strong>#${item.actualId}</strong> <small class="text-muted">(${item.code}) <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="cursor: pointer; margin-left: 4px; color: var(--primary-color); vertical-align: middle;" onclick="app.copyToClipboard('${item.code}')" title="Copiar código"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></small></td>
                                <td><strong>${item.noteType}</strong></td>
                                <td><span style="font-size: 0.75rem; background: var(--bg-card); padding: 0.1rem 0.3rem; border-radius: 4px; border: 1px solid var(--border-color);">Caixa ${item.boxId}</span></td>
                                <td colspan="4" style="color: var(--text-muted);">${dashboard.formatCurrency(item.valor)}</td>
                            </tr>
                        `;
                    });
                }
            }
        });
        tbody.innerHTML = html;
    },

    async deleteAssembly(id) {
        if (!confirm('Deseja realmente excluir esta montagem? A exclusão é irreversível.')) return;
        
        try {
            const response = await app.apiRequest(`/api/assemblies/${id}`, { method: 'DELETE' });
            if (response.ok) {
                this.loadAssemblies();
                dashboard.loadLabels();
            } else {
                alert('Erro ao excluir montagem.');
            }
        } catch (error) {
            console.error('Erro:', error);
            alert('Falha ao tentar excluir.');
        }
    },

    async editAssembly(id) {
        try {
            const response = await app.apiRequest('/api/assemblies');
            if (response.ok) {
                const assemblies = await response.json();
                const a = assemblies.find(x => x.id === id);
                if (!a) return alert('Montagem não encontrada');

                this.editingId = id;
                this.eventName = a.event_name;
                // Restauramos a quantidade original de caixas para que as etiquetas com box > 0 caiam na caixa certa
                this.boxCount = a.box_count || 0;
                
                // Fetch full label objects for the scanned_labels IDs
                const labelIds = JSON.parse(a.scanned_labels || '[]');
                const labelDataArray = a.scanned_labels_data || [];
                
                this.scannedLabels = [];
                this.totalValue = 0;

                for (const lid of labelIds) {
                    const actualId = typeof lid === 'object' ? lid.id : lid;
                    const boxId = typeof lid === 'object' ? (lid.box || 1) : 1;
                    
                    const enriched = labelDataArray.find(x => String(x.id) === String(actualId));
                    if (enriched) {
                        const lbl = {
                            id: actualId,
                            box: boxId,
                            code: enriched.code,
                            note_type: enriched.note_type,
                            isLoaded: true // Impede exclusão visual
                        };
                        this.scannedLabels.push(lbl);
                        this.totalValue += dashboard.getLabelValue(lbl.note_type);
                    } else {
                        // Fallback case
                        const lbl = {
                            id: actualId,
                            box: boxId,
                            code: '-',
                            note_type: 'Desconhecido',
                            isLoaded: true
                        };
                        this.scannedLabels.push(lbl);
                    }
                }

                // Esconder histórico, mostrar scanner
                document.getElementById('btnStartMontagem').classList.add('hidden');
                document.getElementById('montagemHistoryContainer').classList.add('hidden');
                document.getElementById('montagemContent').classList.remove('hidden');
                
                document.getElementById('montagemEventName').textContent = this.eventName + ' (Edição)';
                this.updateTable();
                this.initScanner();

            }
        } catch (error) {
            console.error('Erro ao editar montagem:', error);
        }
    },

    start() {
        this.editingId = null;
        this.boxCount = 0;
        document.getElementById('montagemEventInput').value = '';
        document.getElementById('montagemEventError').classList.add('hidden');
        document.getElementById('montagemEventModal').classList.add('active');
        setTimeout(() => document.getElementById('montagemEventInput').focus(), 100);
    },

    closeModal() {
        document.getElementById('montagemEventModal').classList.remove('active');
    },

    confirmStart() {
        const input = document.getElementById('montagemEventInput').value.trim();
        if (!input) {
            const err = document.getElementById('montagemEventError');
            err.textContent = 'O nome do evento é obrigatório.';
            err.classList.remove('hidden');
            return;
        }

        this.eventName = input;
        this.totalValue = 0;
        this.scannedLabels = [];
        this.closeModal();

        document.getElementById('btnStartMontagem').classList.add('hidden');
        document.getElementById('montagemHistoryContainer').classList.add('hidden');
        document.getElementById('montagemContent').classList.remove('hidden');
        document.getElementById('montagemEventName').textContent = this.eventName;

        this.updateTable();
        this.initScanner();
    },

    stop() {
        if (!confirm('Deseja realmente parar a montagem? Os dados não salvos serão perdidos.')) return;
        
        this.isScanning = false;
        
        // Remover listener
        const input = document.getElementById('montagemScannerInput');
        if (input) {
            input.value = '';
            input.onkeyup = null;
        }

        document.getElementById('btnStartMontagem').classList.remove('hidden');
        document.getElementById('montagemHistoryContainer').classList.remove('hidden');
        document.getElementById('montagemContent').classList.add('hidden');
        
        this.loadAssemblies(); // Recarregar
    },

    initScanner() {
        this.isScanning = true;
        const input = document.getElementById('montagemScannerInput');
        if (input) {
            input.value = '';
            input.focus();
            
            // Focar no input sempre que clicar na tela para nao perder a leitura
            document.querySelector('.scanner-container').onclick = () => input.focus();

            input.onkeyup = (e) => {
                if (e.key === 'Enter') {
                    const text = input.value.trim();
                    if (text) {
                        this.onScanSuccess(text);
                    }
                    input.value = '';
                }
            };
        }
    },

    async onScanSuccess(decodedText) {
        if (!this.isScanning) return;

        // Evitar multiplas requisições para o mesmo código rápido demais
        if (this.scannedLabels.some(l => l.code === decodedText || String(l.id) === decodedText)) {
            // Já leu essa etiqueta, ignorar para não fazer barulho nem requisição
            return;
        }

        try {
            // Buscar etiqueta no backend
            const response = await app.apiRequest(`/api/labels?search=${encodeURIComponent(decodedText)}`);
            
            if (response.ok) {
                const labels = await response.json();
                
                const searchCode = decodedText.trim().toLowerCase();
                const matchedLabel = labels.find(l => 
                    (l.code && String(l.code).toLowerCase() === searchCode) || 
                    String(l.id) === searchCode
                );

                if (matchedLabel) {
                    if (this.scannedLabels.some(l => l.id === matchedLabel.id)) {
                        alert(`A etiqueta #${matchedLabel.id} já foi adicionada nesta montagem!`);
                    } else {
                        this.playBeep();
                        
                        // Assinalar a etiqueta à caixa atualmente aberta
                        matchedLabel.box = this.boxCount + 1;
                        
                        this.scannedLabels.unshift(matchedLabel);
                        const valor = dashboard.getLabelValue(matchedLabel.note_type);
                        this.totalValue += valor;
                        this.updateTable();
                    }
                } else {
                    alert('Etiqueta não encontrada na base de dados.');
                }
            } else {
                console.error('Erro na requisição da etiqueta');
            }
        } catch (error) {
            console.error('Erro ao processar leitura:', error);
        }
    },

    playBeep() {
        try {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (!AudioContext) return;
            const ctx = new AudioContext();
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

    removeLabel(id) {
        const index = this.scannedLabels.findIndex(l => l.id === id);
        if (index > -1) {
            const label = this.scannedLabels[index];
            this.totalValue -= dashboard.getLabelValue(label.note_type);
            this.scannedLabels.splice(index, 1);
            this.updateTable();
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

        const boxData = [];
        for (let i = 1; i <= this.boxCount; i++) {
            boxData.push({ box: i, subtotal: totals[i] || 0 });
        }

        return { boxData, openBoxTotal };
    },

    fecharCaixa() {
        const { openBoxTotal } = this.calculateBoxTotals();
        
        if (openBoxTotal === 0) {
            alert('Não há valor lido na caixa atual para fechar.');
            return;
        }

        this.boxCount++;
        this.updateTable();
        
        // Disparar impressão da etiqueta de caixa automaticamente
        this.printBoxLabel(this.eventName, this.boxCount, openBoxTotal);

        alert(`📦 Caixa ${this.boxCount} fechada localmente com sucesso (Subtotal: ${dashboard.formatCurrency(openBoxTotal)})!\nContinue bipando para iniciar a próxima caixa ou conclua a montagem.`);
        
        // Retornar o foco ao scanner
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
        const heightPx = mmToPx(50);
        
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

        // Data e Hora (Canto inferior esquerdo)
        const now = new Date();
        const dateStr = now.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
        const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        
        ctx.textAlign = 'left';
        ctx.font = '10px Arial';
        ctx.fillStyle = '#555555';
        ctx.fillText(`${dateStr} ${timeStr}`, 6, heightPx * 0.90);

        // Número da caixa (Canto inferior direito, menor)
        ctx.textAlign = 'right';
        ctx.font = 'bold 16px Arial';
        ctx.fillStyle = '#000000';
        const numStr = String(boxNumber).padStart(2, '0');
        ctx.fillText(numStr, widthPx - 8, heightPx * 0.90);

        const dataUrl = canvas.toDataURL('image/png');

        printWindow.document.open();
        printWindow.document.write(`
            <html>
                <head>
                    <title>Imprimir Etiqueta da Caixa</title>
                    <style>
                        body { display: flex; flex-direction: column; justify-content: flex-start; align-items: center; margin: 0; background-color: #f0f0f0; }
                        img { border: 1px solid #ccc; max-width: 100%; box-shadow: 0 4px 6px rgba(0,0,0,0.1); width: 57mm; height: 50mm; }
                        @media print { 
                            body { display: block; background: none; margin: 0; padding: 0; } 
                            img { border: none; box-shadow: none; margin: 0; padding: 0; max-width: none; display: block; width: 57mm; height: 50mm; }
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
        const heightPx = mmToPx(50);
        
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

        // Nome do Evento (Topo)
        let fontSize = 22;
        ctx.font = `bold ${fontSize}px Arial`;
        let evtName = eventName || "Evento Não Definido";
        
        if (ctx.measureText(evtName).width > widthPx - 10) {
            fontSize = 16;
            ctx.font = `bold ${fontSize}px Arial`;
            if (ctx.measureText(evtName).width > widthPx - 10) {
                evtName = evtName.substring(0, 18) + "...";
            }
        }
        ctx.fillText(evtName, widthPx / 2, heightPx * 0.18);

        // Número da caixa / total (centro, grande)
        const boxStr = String(boxNumber).padStart(2, '0');
        const totalStr = String(totalBoxes).padStart(2, '0');
        const boxText = `${boxStr} / ${totalStr}`;
        ctx.font = 'bold 52px Arial';
        if (ctx.measureText(boxText).width > widthPx - 16) {
            ctx.font = 'bold 42px Arial';
        }
        ctx.fillText(boxText, widthPx / 2, heightPx * 0.55);

        // Data e Hora (Rodapé)
        const now = new Date();
        const dateStr = now.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
        const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        
        ctx.font = '10px Arial';
        ctx.fillStyle = '#555555';
        ctx.fillText(`${dateStr} ${timeStr}`, widthPx / 2, heightPx * 0.90);

        const dataUrl = canvas.toDataURL('image/png');

        printWindow.document.open();
        printWindow.document.write(`
            <html>
                <head>
                    <title>Etiqueta Total de Caixa</title>
                    <style>
                        body { display: flex; flex-direction: column; justify-content: flex-start; align-items: center; margin: 0; background-color: #f0f0f0; }
                        img { border: 1px solid #ccc; max-width: 100%; box-shadow: 0 4px 6px rgba(0,0,0,0.1); width: 57mm; height: 50mm; }
                        @media print { 
                            body { display: block; background: none; margin: 0; padding: 0; } 
                            img { border: none; box-shadow: none; margin: 0; padding: 0; max-width: none; display: block; width: 57mm; height: 50mm; }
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
        const a = this.historyData.find(x => x.id === assemblyId);
        if (!a) return alert('Montagem não encontrada.');

        const totalBoxes = a.box_count || 0;
        if (totalBoxes === 0) return alert('Esta montagem não possui caixas.');

        if (!confirm(`Reimprimir ${totalBoxes} etiqueta(s) de total (XX/${String(totalBoxes).padStart(2,'0')}) para "${a.event_name}"?`)) return;

        // Gerar todas as etiquetas e imprimir em uma única janela
        const mmToPx = mm => Math.round(mm * 96 / 25.4);
        const widthPx = mmToPx(57);
        const heightPx = mmToPx(50);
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

            let fontSize = 22;
            ctx.font = `bold ${fontSize}px Arial`;
            let evtName = a.event_name || "Evento Não Definido";
            if (ctx.measureText(evtName).width > widthPx - 10) {
                fontSize = 16;
                ctx.font = `bold ${fontSize}px Arial`;
                if (ctx.measureText(evtName).width > widthPx - 10) {
                    evtName = evtName.substring(0, 18) + "...";
                }
            }
            ctx.fillText(evtName, widthPx / 2, heightPx * 0.18);

            const boxStr = String(i).padStart(2, '0');
            const totalStr = String(totalBoxes).padStart(2, '0');
            const boxText = `${boxStr} / ${totalStr}`;
            ctx.font = 'bold 52px Arial';
            if (ctx.measureText(boxText).width > widthPx - 16) {
                ctx.font = 'bold 42px Arial';
            }
            ctx.fillText(boxText, widthPx / 2, heightPx * 0.55);

            const now = new Date();
            const dateStr = now.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
            const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
            ctx.font = '10px Arial';
            ctx.fillStyle = '#555555';
            ctx.fillText(`${dateStr} ${timeStr}`, widthPx / 2, heightPx * 0.90);

            images.push(canvas.toDataURL('image/png'));
        }

        this._openPrintWindow(images, `Reimprimir Total - ${a.event_name}`);
    },

    // Reimprimir etiquetas de subtotal (valor) de uma montagem do histórico
    reprintSubtotalLabels(assemblyId) {
        const a = this.historyData.find(x => x.id === assemblyId);
        if (!a) return alert('Montagem não encontrada.');

        let boxDataArray = [];
        try { boxDataArray = JSON.parse(a.box_data || '[]'); } catch(e) {}
        if (boxDataArray.length === 0) return alert('Esta montagem não possui dados de caixas.');

        if (!confirm(`Reimprimir ${boxDataArray.length} etiqueta(s) de subtotal para "${a.event_name}"?`)) return;

        // Gerar todas as etiquetas e imprimir em uma única janela
        const mmToPx = mm => Math.round(mm * 96 / 25.4);
        const widthPx = mmToPx(57);
        const heightPx = mmToPx(50);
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

            ctx.textAlign = 'center';
            let fontSize = 22;
            ctx.font = `bold ${fontSize}px Arial`;
            let evtName = a.event_name || "Evento Não Definido";
            if (ctx.measureText(evtName).width > widthPx - 10) {
                fontSize = 16;
                ctx.font = `bold ${fontSize}px Arial`;
                if (ctx.measureText(evtName).width > widthPx - 10) {
                    evtName = evtName.substring(0, 18) + "...";
                }
            }
            ctx.fillText(evtName, widthPx / 2, heightPx * 0.15);

            ctx.textAlign = 'center';
            const valueText = dashboard.formatCurrency(b.subtotal);
            let valueFontSize = 42;
            ctx.font = `bold ${valueFontSize}px Arial`;
            if (ctx.measureText(valueText).width > widthPx - 16) {
                valueFontSize = 34;
                ctx.font = `bold ${valueFontSize}px Arial`;
            }
            ctx.fillText(valueText, widthPx / 2, heightPx * 0.50);

            const now = new Date();
            const dateStr = now.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
            const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
            ctx.textAlign = 'left';
            ctx.font = '10px Arial';
            ctx.fillStyle = '#555555';
            ctx.fillText(`${dateStr} ${timeStr}`, 6, heightPx * 0.90);

            ctx.textAlign = 'right';
            ctx.font = 'bold 16px Arial';
            ctx.fillStyle = '#000000';
            const numStr = String(b.box).padStart(2, '0');
            ctx.fillText(numStr, widthPx - 8, heightPx * 0.90);

            images.push(canvas.toDataURL('image/png'));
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
                        img { border: 1px solid #ccc; box-shadow: 0 4px 6px rgba(0,0,0,0.1); width: 57mm; height: 50mm; }
                        .page-break { width: 100%; border-bottom: 1px dashed #999; margin: 5px 0; }
                        @media print {
                            body { display: block; background: none; margin: 0; padding: 0; gap: 0; }
                            img { border: none; box-shadow: none; margin: 0; padding: 0; max-width: none; display: block; width: 57mm; height: 50mm; }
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

    updateTable() {
        document.getElementById('montagemCount').textContent = this.scannedLabels.length;
        document.getElementById('montagemTotalValue').textContent = dashboard.formatCurrency(this.totalValue);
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
                    html += `<div style="background: var(--bg-surface); padding: 0.4rem 0.8rem; border-radius: 4px; border-left: 3px solid var(--primary-color);">📦 <strong>Caixa ${b.box}</strong>: <span style="color: var(--success-color); font-weight: bold;">${dashboard.formatCurrency(b.subtotal)}</span></div>`;
                });
                if (openBoxTotal > 0 || this.scannedLabels.length > 0) {
                    html += `<div style="background: var(--bg-surface); padding: 0.4rem 0.8rem; border-radius: 4px; border-left: 3px solid var(--warning-color);">🔄 <strong>Caixa ${this.boxCount + 1} (Aberta)</strong>: <span style="color: var(--success-color); font-weight: bold;">${dashboard.formatCurrency(openBoxTotal)}</span></div>`;
                }
                boxContainer.innerHTML = html;
            }
        }

        const tbody = document.getElementById('montagemTableBody');
        
        if (this.scannedLabels.length === 0) {
            tbody.innerHTML = `<tr><td colspan="4" class="text-center text-muted">Nenhuma etiqueta lida ainda. Aguardando leitura...</td></tr>`;
            return;
        }

        let html = '';
        this.scannedLabels.forEach(label => {
            const valor = dashboard.getLabelValue(label.note_type);
            const caixaBadge = label.box && label.box <= this.boxCount 
                ? `<span style="font-size: 0.75rem; background: var(--bg-secondary); padding: 0.1rem 0.3rem; border-radius: 4px;">Caixa ${label.box}</span>`
                : `<span style="font-size: 0.75rem; background: var(--warning-color); color: #000; padding: 0.1rem 0.3rem; border-radius: 4px;">Aberta</span>`;

            html += `
                <tr style="animation: highlight 1s ease-out;">
                    <td>
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <div><strong>#${label.id}</strong><br>${caixaBadge}</div>
                            <div style="text-align: right;"><small class="text-muted" style="display: flex; align-items: center;">${label.code} <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="cursor: pointer; margin-left: 4px; color: var(--primary-color);" onclick="app.copyToClipboard('${label.code}')" title="Copiar código"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></small></div>
                        </div>
                    </td>
                    <td><strong>${label.note_type}</strong></td>
                    <td>${dashboard.formatCurrency(valor)}</td>
                    <td style="text-align: center;">
                        <button class="btn btn-error" style="padding: 0.3rem 0.6rem; font-size: 0.8rem;" onclick="montagem.removeLabel(${label.id})" title="Remover da lista">❌</button>
                    </td>
                </tr>
            `;
        });

        tbody.innerHTML = html;
    },

    async save() {
        if (this.scannedLabels.length === 0) {
            alert('Não há etiquetas para salvar nesta montagem.');
            return;
        }

        // Se houver valor na caixa aberta, avisar/forçar o fechamento ou apenas agrupar como a última caixa
        const { boxData, openBoxTotal } = this.calculateBoxTotals();
        let finalBoxCount = this.boxCount;
        let finalBoxData = [...boxData];

        if (openBoxTotal > 0) {
            finalBoxCount++;
            finalBoxData.push({ box: finalBoxCount, subtotal: openBoxTotal });
        }

        const msg = this.editingId 
            ? `Deseja concluir a edição da montagem "${this.eventName}"?`
            : `Concluir montagem "${this.eventName}" com ${this.scannedLabels.length} etiquetas em ${finalBoxCount} caixa(s)?`;

        if (!confirm(msg)) return;

        try {
            const payload = {
                event_name: this.eventName,
                total_value: this.totalValue,
                box_count: finalBoxCount,
                box_data: finalBoxData,
                scanned_labels: this.scannedLabels.map(l => ({ id: l.id, box: l.box }))
            };

            const url = this.editingId ? `/api/assemblies/${this.editingId}` : '/api/assemblies';
            const method = this.editingId ? 'PUT' : 'POST';

            const response = await app.apiRequest(url, {
                method: method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (response.ok) {
                // Imprimir etiquetas de total (XX/YY) para cada caixa em uma única janela
                if (finalBoxCount > 0) {
                    const mmToPx = mm => Math.round(mm * 96 / 25.4);
                    const widthPx = mmToPx(57);
                    const heightPx = mmToPx(50);
                    const images = [];

                    for (let i = 1; i <= finalBoxCount; i++) {
                        const canvas = document.createElement('canvas');
                        canvas.width = widthPx;
                        canvas.height = heightPx;
                        const ctx = canvas.getContext('2d');

                        ctx.fillStyle = '#ffffff';
                        ctx.fillRect(0, 0, widthPx, heightPx);
                        ctx.fillStyle = '#000000';
                        ctx.textBaseline = 'middle';
                        ctx.textAlign = 'center';

                        let fontSize = 22;
                        ctx.font = `bold ${fontSize}px Arial`;
                        let evtName = this.eventName || "Evento Não Definido";
                        if (ctx.measureText(evtName).width > widthPx - 10) {
                            fontSize = 16;
                            ctx.font = `bold ${fontSize}px Arial`;
                            if (ctx.measureText(evtName).width > widthPx - 10) {
                                evtName = evtName.substring(0, 18) + "...";
                            }
                        }
                        ctx.fillText(evtName, widthPx / 2, heightPx * 0.18);

                        const boxStr = String(i).padStart(2, '0');
                        const totalStr = String(finalBoxCount).padStart(2, '0');
                        const boxText = `${boxStr} / ${totalStr}`;
                        ctx.font = 'bold 52px Arial';
                        if (ctx.measureText(boxText).width > widthPx - 16) {
                            ctx.font = 'bold 42px Arial';
                        }
                        ctx.fillText(boxText, widthPx / 2, heightPx * 0.55);

                        const now = new Date();
                        const dateStr = now.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
                        const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
                        ctx.font = '10px Arial';
                        ctx.fillStyle = '#555555';
                        ctx.fillText(`${dateStr} ${timeStr}`, widthPx / 2, heightPx * 0.90);

                        images.push(canvas.toDataURL('image/png'));
                    }

                    this._openPrintWindow(images, `Etiquetas Total - ${this.eventName}`);
                }

                alert('Montagem salva com sucesso!');
                
                this.isScanning = false;
                document.getElementById('btnStartMontagem').classList.remove('hidden');
                document.getElementById('montagemHistoryContainer').classList.remove('hidden');
                document.getElementById('montagemContent').classList.add('hidden');
                
                this.loadAssemblies();
            } else {
                const data = await response.json();
                alert('Erro ao salvar montagem: ' + data.error);
            }
        } catch (error) {
            console.error('Erro ao salvar montagem:', error);
            alert('Falha ao tentar salvar a montagem.');
        }
    },

    async viewPhotos(assemblyId) {
        try {
            const response = await app.apiRequest(`/api/assemblies/${assemblyId}/photos`);
            if (!response.ok) { alert('Erro ao carregar fotos.'); return; }
            const photos = await response.json();
            
            if (photos.length === 0) { alert('Nenhuma foto encontrada para esta montagem.'); return; }
            
            // Criar modal overlay
            const overlay = document.createElement('div');
            overlay.id = 'photoModal';
            overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.85);z-index:10000;display:flex;flex-direction:column;align-items:center;justify-content:center;';
            
            let html = `<div style="background:var(--bg-card);border-radius:10px;padding:1.5rem;max-width:90vw;max-height:90vh;overflow-y:auto;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
                    <h3 style="margin:0;">Fotos da Montagem (${photos.length})</h3>
                    <button onclick="document.getElementById('photoModal').remove()" style="background:none;border:1px solid var(--border-color);color:var(--text-color);padding:0.3rem 0.6rem;border-radius:4px;cursor:pointer;font-size:0.9rem;">✕ Fechar</button>
                </div>
                <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:1rem;">`;
            
            photos.forEach(p => {
                const src = p.image.startsWith('data:') ? p.image : `data:image/jpeg;base64,${p.image}`;
                html += `<div style="border:1px solid var(--border-color);border-radius:8px;overflow:hidden;">
                    <img src="${src}" style="width:100%;display:block;cursor:pointer;" onclick="window.open(this.src)" title="Clique para ampliar">
                    <div style="padding:0.4rem;font-size:0.8rem;color:var(--text-muted);text-align:center;">${p.filename || 'foto'}</div>
                </div>`;
            });
            
            html += '</div></div>';
            overlay.innerHTML = html;
            overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };
            document.body.appendChild(overlay);
        } catch (error) {
            console.error('Erro ao carregar fotos:', error);
            alert('Falha ao carregar fotos.');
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
