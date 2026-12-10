const b2b = {
    currentClientId: null,
    currentClientName: null,
    partnerAssemblies: [],
    expandedB2b: new Set(),
    photosCache: {},

    showPartner(id, name) {
        this.photosCache = {};
        this.currentClientId = id;
        this.currentClientName = name;
        
        document.querySelectorAll('.view-content').forEach(el => el.classList.add('hidden'));
        document.getElementById('b2bView').classList.remove('hidden');
        document.getElementById('b2bPartnerName').textContent = name;

        const fluxoSel = document.getElementById('b2bPartnerFluxoSelect');
        if (fluxoSel && typeof clientesModule !== 'undefined') {
            const clientObj = (clientesModule.clientsData || []).find(c => String(c.id) === String(id));
            fluxoSel.value = clientesModule.normalizeFluxo(clientObj ? clientObj.fluxo_especie : 'Médio');
        }
        
        const searchInput = document.getElementById('b2bEventSearch');
        if (searchInput) searchInput.value = '';

        const presetSelect = document.getElementById('b2bFilterPreset');
        if (presetSelect && presetSelect.value) {
            this.applyPresetFilter();
        } else {
            const startInput = document.getElementById('b2bFilterStartDate');
            const endInput = document.getElementById('b2bFilterEndDate');
            if (!startInput.value || !endInput.value) {
                const now = new Date();
                startInput.value = `${now.getFullYear()}-01-01`;
                endInput.value = `${now.getFullYear()}-12-31`;
            }
            this.loadPartnerData();
        }
    },

    applyPresetFilter() {
        const preset = document.getElementById('b2bFilterPreset').value;
        const startDateEl = document.getElementById('b2bFilterStartDate');
        const endDateEl = document.getElementById('b2bFilterEndDate');
        
        const today = new Date();
        const year = today.getFullYear();
        const month = String(today.getMonth() + 1).padStart(2, '0');
        
        if (preset === 'todos') {
            startDateEl.value = '';
            endDateEl.value = '';
        } else if (preset === 'ano') {
            startDateEl.value = `${year}-01-01`;
            endDateEl.value = `${year}-12-31`;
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
            const diffToWednesday = (dayOfWeek + 7 - 3) % 7;
            const firstDayOfWeek = new Date(today);
            firstDayOfWeek.setDate(today.getDate() - diffToWednesday);
            const lastDayOfWeek = new Date(firstDayOfWeek);
            lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 6);
            
            startDateEl.value = `${firstDayOfWeek.getFullYear()}-${String(firstDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(firstDayOfWeek.getDate()).padStart(2, '0')}`;
            endDateEl.value = `${lastDayOfWeek.getFullYear()}-${String(lastDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(lastDayOfWeek.getDate()).padStart(2, '0')}`;
        }
        
        this.loadPartnerData();
    },

    backToClients() {
        document.querySelectorAll('.view-content').forEach(el => el.classList.add('hidden'));
        document.getElementById('clientesView').classList.remove('hidden');
    },

    editCurrentPartner() {
        if (this.currentClientId && typeof clientesModule !== 'undefined' && clientesModule.openEditModal) {
            clientesModule.openEditModal(this.currentClientId);
        }
    },

    async loadPartnerData() {
        if (!this.currentClientId) return;

        try {
            const response = await app.apiRequest('/api/assemblies');
            if (response.ok) {
                const allAssemblies = await response.json();
                
                const startDateStr = document.getElementById('b2bFilterStartDate').value;
                const endDateStr = document.getElementById('b2bFilterEndDate').value;
                
                const start = startDateStr ? new Date(startDateStr + 'T00:00:00') : new Date(0);
                const end = endDateStr ? new Date(endDateStr + 'T23:59:59') : new Date();

                this.partnerAssemblies = allAssemblies.filter(a => {
                    if (a.client_id != this.currentClientId) return false;
                    if (!a.created_at) return false;
                    const dateStr = a.created_at.includes('T') ? a.created_at : a.created_at.replace(' ', 'T');
                    const d = new Date(dateStr);
                    return d >= start && d <= end;
                });

                this.renderDashboard();
            }
        } catch (error) {
            console.error('Erro ao carregar dados do parceiro:', error);
        }
    },

    async _loadPhotos(assemblyId) {
        try {
            const response = await app.apiRequest('/api/assemblies/' + assemblyId + '/photos');
            if (response.ok) {
                this.photosCache[assemblyId] = await response.json();
            }
        } catch (error) {
            console.error('Erro ao carregar fotos:', error);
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

    renderDashboard() {
        let totalVolume = 0;
        let totalLabels = 0;
        let totalBoxes = 0;
        let concludedCount = 0;
        let pendingCount = 0;

        const typeCounts = {};

        this.partnerAssemblies.forEach(a => {
            const labels = a.scanned_labels ? JSON.parse(a.scanned_labels) : [];
            const labelCount = a.label_count !== undefined ? a.label_count : labels.length;
            const isConcluded = a.status !== 'parcial' && a.status !== 'aguardando' && (labelCount > 0 || parseFloat(a.loose_change || 0) > 0);

            if (isConcluded) {
                concludedCount++;
                totalVolume += parseFloat(a.total_value || 0);
                totalLabels += labelCount;

                if (a.event_parameters) {
                    try {
                        const params = typeof a.event_parameters === 'string' ? JSON.parse(a.event_parameters) : a.event_parameters;
                        totalBoxes += (Number(params.estacionamento) || 0);
                        totalBoxes += (Number(params.caixas_duo) || 0);
                        totalBoxes += (Number(params.caixas_kilo) || 0);
                        totalBoxes += (Number(params.bilheteria) || 0);
                    } catch(e) {}
                }

                if (a.scanned_labels_data) {
                    a.scanned_labels_data.forEach(lbl => {
                        const type = lbl.note_type || 'Desconhecido';
                        typeCounts[type] = (typeCounts[type] || 0) + 1;
                    });
                }
            } else {
                pendingCount++;
            }
        });

        document.getElementById('b2bKpiVolume').textContent = dashboard.formatCurrency(totalVolume);
        document.getElementById('b2bKpiEventos').textContent = concludedCount + pendingCount;
        document.getElementById('b2bKpiEtiquetas').textContent = totalLabels;
        
        const ticketMedio = totalBoxes > 0 ? totalVolume / totalBoxes : 0;
        document.getElementById('b2bKpiTicket').textContent = dashboard.formatCurrency(ticketMedio);

        // Renderizar Ranking
        const rankingContainer = document.getElementById('b2bRankingContainer');
        if (rankingContainer) {
            const sortedTypes = Object.entries(typeCounts).sort((a, b) => b[1] - a[1]);
            if (sortedTypes.length === 0) {
                rankingContainer.innerHTML = '<div class="text-muted">Nenhum dado para o per\u00edodo selecionado.</div>';
            } else {
                let rankingHtml = '';
                sortedTypes.forEach(([type, count]) => {
                    let labelColor = 'var(--text-color)';
                    const t = type.toLowerCase();
                    if (t.includes('moeda')) labelColor = '#f39c12';
                    else if (t.includes('2')) labelColor = '#3498db';
                    else if (t.includes('5') && !t.includes('50')) labelColor = '#9b59b6';
                    else if (t.includes('10') && !t.includes('100')) labelColor = '#e74c3c';
                    else if (t.includes('20')) labelColor = '#e67e22';
                    else if (t.includes('50')) labelColor = '#2ecc71';
                    else if (t.includes('100')) labelColor = '#1abc9c';
                    else if (t.includes('bloco')) labelColor = '#34495e';

                    rankingHtml += '<div style="background: linear-gradient(135deg, ' + labelColor + '25 0%, var(--bg-surface) 100%); border: 1px solid var(--border-color); border-bottom: 3px solid ' + labelColor + '; padding: 0.5rem 1rem; border-radius: 6px; display: flex; flex-direction: column; align-items: center; min-width: 100px; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">';
                    rankingHtml += '<span style="font-size: 1.3rem; font-weight: bold; color: var(--text-color);">' + count + '</span>';
                    rankingHtml += '<span style="font-size: 0.75rem; font-weight: bold; color: ' + labelColor + '; margin-top: 4px; text-transform: uppercase;">' + type + '</span>';
                    rankingHtml += '</div>';
                });
                rankingContainer.innerHTML = rankingHtml;
            }
        }

        this.renderHistory();
    },

    filterHistory() {
        this.renderHistory();
    },

    async toggleExpand(id) {
        if (this.expandedB2b.has(id)) {
            this.expandedB2b.delete(id);
        } else {
            this.expandedB2b.add(id);
            if (!this.photosCache[id]) {
                await this._loadPhotos(id);
            }
        }
        this.renderHistory();
    },

    renderHistory() {
        const tbody = document.getElementById('b2bHistoryTableBody');
        if (!tbody) return;

        const searchInput = document.getElementById('b2bEventSearch');
        const searchTerm = searchInput ? searchInput.value.trim().toLowerCase() : '';

        let filtered = this.partnerAssemblies;
        if (searchTerm) {
            filtered = filtered.filter(a => {
                const key = String(a.event_id || a.event_name || '').toLowerCase();
                return key === searchTerm || (a.event_name && a.event_name.toLowerCase().includes(searchTerm));
            });
        }

        if (filtered.length === 0) {
            const msg = searchTerm ? 'Nenhum evento encontrado para "' + app.escapeHtml(searchTerm) + '".' : 'Nenhum evento encontrado para este per\u00edodo.';
            tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">' + msg + '</td></tr>';
            return;
        }

        let html = '';
        const sorted = [...filtered].sort((a,b) => new Date(b.created_at) - new Date(a.created_at));

        sorted.forEach(a => {
            const labels = a.scanned_labels ? JSON.parse(a.scanned_labels) : [];
            const labelCount = a.label_count !== undefined ? a.label_count : labels.length;
            const labelDataArray = a.scanned_labels_data || [];
            
            const isConcluded = labelCount > 0 || parseFloat(a.loose_change || 0) > 0;
            const isExpanded = this.expandedB2b.has(a.id);
            const looseChange = parseFloat(a.loose_change || 0);
            
            const rowStyle = isConcluded 
                ? 'cursor: pointer; background: linear-gradient(90deg, rgba(46, 204, 113, 0.08) 0%, transparent 100%); border-left: 4px solid var(--success-color);'
                : 'cursor: pointer; border-left: 4px solid var(--warning-color);';

            const statusHtml = isConcluded 
                ? '<span class="badge badge-success">Conclu\u00eddo</span>' 
                : '<span class="badge" style="background: var(--warning-color); color: #000;">Previs\u00e3o</span>';

            const expandIcon = isExpanded ? '\u25BC' : '\u25B6';
            const looseHtml = looseChange > 0 ? ' + <span style="color: var(--warning-color);" title="Troco Avulso">\uD83D\uDCB0</span>' : '';

            html += '<tr style="' + rowStyle + '" onclick="b2b.toggleExpand(' + a.id + ')">';
            html += '<td>' + utils.formatDateTime(a.created_at) + '</td>';
            html += '<td><strong>' + app.escapeHtml(a.event_name) + '</strong></td>';
            html += '<td>' + (isConcluded ? labels.length : 0) + looseHtml + '</td>';
            html += '<td style="color: var(--success-color); font-weight: bold;">' + dashboard.formatCurrency(a.total_value) + '</td>';
            html += '<td>' + statusHtml + ' <span style="font-size: 0.75rem; color: var(--text-muted); margin-left: 0.3rem;">' + expandIcon + '</span></td>';
            html += '</tr>';

            if (isExpanded && isConcluded) {
                const typeSummary = {};
                const labelItems = [];

                // Usar scanned_labels_data que ja vem com note_type e code da API
                labels.forEach((lid, idx) => {
                    const actualId = typeof lid === 'object' && lid !== null ? lid.id : lid;
                    const boxId = typeof lid === 'object' && lid !== null ? (lid.box || 1) : 1;
                    
                    // Buscar dados completos em scanned_labels_data (API)
                    const lblData = labelDataArray.find(d => String(d.id) === String(actualId));
                    const noteType = lblData ? lblData.note_type : 'Desconhecido';
                    const code = lblData ? (lblData.code || '-') : '-';
                    const valor = dashboard.getLabelValue(noteType);
                    typeSummary[noteType] = (typeSummary[noteType] || 0) + 1;
                    labelItems.push({ actualId, boxId, noteType, code, valor });
                });

                // Box data
                if (a.box_data) {
                    try {
                        const boxDataArray = JSON.parse(a.box_data);
                        if (boxDataArray && boxDataArray.length > 0 && boxDataArray[0].box !== undefined) {
                            let boxesHtml = '';
                            boxDataArray.forEach(b => {
                                const boxLabelCount = labelItems.filter(i => i.boxId === b.box).length;
                                boxesHtml += '<div style="display:inline-block; margin-right:0.5rem; margin-top:0.3rem; background: var(--bg-card); padding: 0.3rem 0.7rem; border-radius:6px; border-left:3px solid var(--primary); font-size:0.85rem; border: 1px solid var(--border-color);">\uD83D\uDCE6 <strong>Caixa ' + b.box + '</strong>: <span style="font-weight:bold; color: var(--success-color);">' + dashboard.formatCurrency(b.subtotal) + '</span> <span style="opacity:0.7;">(' + boxLabelCount + ')</span></div>';
                            });
                            html += '<tr class="row-sub-item" style="background-color: var(--bg-surface);">';
                            html += '<td colspan="5" style="padding: 0.8rem 1rem;">';
                            html += '<div style="margin-bottom:0.4rem;"><strong style="font-size:0.85rem; color:var(--text-muted);">\uD83D\uDCE6 Caixas:</strong></div>';
                            html += boxesHtml;
                            html += '</td></tr>';
                        }
                    } catch(e) {}
                }

                // Resumo por tipo
                const sortedTypes = Object.entries(typeSummary).sort((x, y) => y[1] - x[1]);
                if (sortedTypes.length > 0) {
                    let typeHtml = '';
                    sortedTypes.forEach(([type, count]) => {
                        let labelColor = 'var(--text-color)';
                        const t = type.toLowerCase();
                        if (t.includes('moeda')) labelColor = '#f39c12';
                        else if (t.includes('2')) labelColor = '#3498db';
                        else if (t.includes('5') && !t.includes('50')) labelColor = '#9b59b6';
                        else if (t.includes('10') && !t.includes('100')) labelColor = '#e74c3c';
                        else if (t.includes('20')) labelColor = '#e67e22';
                        else if (t.includes('50')) labelColor = '#2ecc71';
                        else if (t.includes('100')) labelColor = '#1abc9c';
                        else if (t.includes('bloco')) labelColor = '#34495e';
                        const valor = dashboard.getLabelValue(type) * count;
                        typeHtml += '<div style="display:inline-flex; align-items:center; gap:0.4rem; margin-right:0.8rem; margin-top:0.3rem; background: linear-gradient(135deg, ' + labelColor + '20 0%, var(--bg-card) 100%); padding: 0.3rem 0.6rem; border-radius:6px; border-left:3px solid ' + labelColor + '; font-size:0.85rem;"><strong style="color:' + labelColor + ';">' + count + 'x</strong> ' + type + ' <span style="color:var(--text-muted); font-size:0.75rem;">(' + dashboard.formatCurrency(valor) + ')</span></div>';
                    });
                    html += '<tr class="row-sub-item" style="background-color: var(--bg-surface);">';
                    html += '<td colspan="5" style="padding: 0.5rem 1rem;">';
                    html += '<div style="margin-bottom:0.3rem;"><strong style="font-size:0.85rem; color:var(--text-muted);">Quantidade por Tipo:</strong></div>';
                    html += typeHtml;
                    html += '</td></tr>';
                }

                // Fotos
                const photos = this.photosCache[a.id] || [];
                if (photos.length > 0) {
                    let photosHtml = '';
                    photos.forEach(p => {
                        photosHtml += '<div style="display:inline-block; position:relative; margin: 0.3rem;">';
                        photosHtml += '<img src="' + p.image + '" alt="' + (p.filename || 'foto') + '" style="width: 120px; height: 90px; object-fit: cover; border-radius: 6px; border: 1px solid var(--border-color); cursor: pointer;" onclick="event.stopPropagation(); b2b.viewPhoto(' + a.id + ', ' + p.id + ')" />';
                        photosHtml += '</div>';
                    });
                    html += '<tr class="row-sub-item" style="background-color: var(--bg-surface);">';
                    html += '<td colspan="5" style="padding: 0.5rem 1rem;">';
                    html += '<div style="margin-bottom:0.3rem;"><strong style="font-size:0.85rem; color:var(--text-muted);">\uD83D\uDCF7 Fotos (' + photos.length + '):</strong></div>';
                    html += '<div style="display: flex; flex-wrap: wrap; gap: 0.3rem;">' + photosHtml + '</div>';
                    html += '</td></tr>';
                }

                // Troco avulso
                if (looseChange > 0) {
                    html += '<tr class="row-sub-item" style="background-color: var(--bg-surface);">';
                    html += '<td colspan="5" style="padding: 0.5rem 1rem;">';
                    html += '<div style="display:inline-flex; align-items:center; gap:0.4rem; background: rgba(241,196,15,0.1); padding: 0.3rem 0.6rem; border-radius:6px; border-left:3px solid var(--warning-color); font-size:0.85rem;">\uD83D\uDCB0 <strong>Troco Avulso:</strong> <span style="color: var(--warning-color); font-weight: bold;">' + dashboard.formatCurrency(looseChange) + '</span></div>';
                    html += '</td></tr>';
                }

                // Lista de etiquetas
                if (labelItems.length > 0) {
                    labelItems.forEach(item => {
                        html += '<tr class="row-sub-item" style="background-color: var(--bg-secondary);">';
                        html += '<td colspan="2"><span style="display:inline-block; width: 1.5rem; text-align: right; margin-right: 0.5rem; color: var(--text-muted);">\u21B3</span><strong>#' + item.actualId + '</strong> <small class="text-muted">(' + item.code + ')</small></td>';
                        html += '<td><strong>' + item.noteType + '</strong></td>';
                        html += '<td colspan="2" style="color: var(--text-muted);">' + dashboard.formatCurrency(item.valor) + ' <span style="font-size: 0.75rem; background: var(--bg-card); padding: 0.1rem 0.3rem; border-radius: 4px; border: 1px solid var(--border-color); margin-left: 0.3rem;">Caixa ' + item.boxId + '</span></td>';
                        html += '</tr>';
                    });
                }
            }
        });

        tbody.innerHTML = html;
    }
};

window.b2b = b2b;
