// Componente de Etiqueta - Mostra TODAS as etiquetas (desmontagem + etiqueta)
const etiquetaModule = {
    labels: [],
    groupedLabels: [],
    selectedIds: new Set(),
    expandedGroups: new Set(),
    filterTimeout: null,
    deleteLabelId: null,
    deleteGroupId: null,
    currentPage: 1,
    itemsPerPage: 30,

    getLabelValue(noteType) {
        const type = String(noteType).toLowerCase();
        if (type === '2') return 200;
        if (type === '5' || type === '10') return 300;
        if (type === 'bloco') return 250;
        if (type === 'moedas' || type === 'moeda') return 50;
        return 0;
    },

    formatCurrency(value) {
        return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    },

    async loadLabels() {
        if (typeof app !== 'undefined' && app.showLoading) app.showLoading("Buscando etiquetas do servidor...");
        try {
            const noteType = document.getElementById('etq-filterNoteType').value;
            const startDate = document.getElementById('etq-filterStartDate').value;
            const endDate = document.getElementById('etq-filterEndDate').value;
            const userId = document.getElementById('etq-filterUser') ? document.getElementById('etq-filterUser').value : '';
            const search = document.getElementById('etq-filterSearch').value;
            const showDeleted = document.getElementById('etq-filterDeleted') ? document.getElementById('etq-filterDeleted').value : 'false';
            const source = document.getElementById('etq-filterSource') ? document.getElementById('etq-filterSource').value : '';
            const status = document.getElementById('etq-filterStatus') ? document.getElementById('etq-filterStatus').value : '';

            let url = '/api/labels?';
            const params = new URLSearchParams();
            // Sem filtro de view = retorna TODAS as etiquetas

            if (noteType) params.append('note_type', noteType);
            if (startDate) params.append('start_date', startDate);
            if (endDate) params.append('end_date', endDate);
            if (userId) params.append('created_by', userId);
            if (search) params.append('search', search);
            if (showDeleted === 'true') params.append('show_deleted', 'true');
            if (source) params.append('source', source);
            if (status) params.append('status', status);

            const response = await app.apiRequest(url + params.toString());
            const countResponse = await app.apiRequest('/api/labels/count');

            if (response.ok) {
                this.labels = await response.json();
                
                let totalGeradas = 0;
                if (countResponse.ok) {
                    const countData = await countResponse.json();
                    totalGeradas = countData.total || 0;
                }
                const totalFiltradas = this.labels.length;
                const countEl = document.getElementById('etq-labelsCount');
                if (countEl) {
                    countEl.textContent = `${totalFiltradas} / ${totalGeradas}`;
                }

                const currentIds = new Set(this.labels.map(l => l.id));
                for (const id of this.selectedIds) {
                    if (!currentIds.has(id)) {
                        this.selectedIds.delete(id);
                    }
                }
                
                if (typeof app !== 'undefined' && app.updateLoadingMessage) {
                    await app.updateLoadingMessage("Renderizando os lotes...");
                }
                this.buildGroups();
                this.currentPage = 1;
                this.renderLabels();
                this.updateSelectionSum();
            } else {
                console.error('Erro ao carregar etiquetas (módulo etiqueta)');
            }
        } catch (error) {
            console.error('Erro ao carregar etiquetas (módulo etiqueta):', error);
        } finally {
            if (typeof app !== 'undefined' && app.hideLoading) app.hideLoading();
        }
    },

    async loadUsersForFilter() {
        if (app.user.role !== 'master') return;

        const filterUser = document.getElementById('etq-filterUser');
        if (!filterUser) return;

        const filterUserContainer = document.getElementById('etq-filterUserContainer');
        const filterDeletedContainer = document.getElementById('etq-filterDeletedContainer');
        if (filterUserContainer) filterUserContainer.classList.remove('hidden');
        if (filterDeletedContainer) filterDeletedContainer.classList.remove('hidden');

        try {
            const response = await app.apiRequest('/api/users');
            if (response.ok) {
                const users = await response.json();
                const currentVal = filterUser.value;
                filterUser.innerHTML = '<option value="">Todos os Usuários</option>' +
                    users.map(u => `<option value="${u.id}">${u.username}</option>`).join('');
                filterUser.value = currentVal;
            }
        } catch (error) {
            console.error('Erro ao carregar usuários para filtro:', error);
        }
    },

    buildGroups() {
        this.groupedLabels = [];
        const eventGroups = {};

        this.labels.forEach((label) => {
            if (label.event_name) {
                if (eventGroups[label.event_name] !== undefined) {
                    this.groupedLabels[eventGroups[label.event_name]].items.push(label);
                } else {
                    eventGroups[label.event_name] = this.groupedLabels.length;
                    this.groupedLabels.push({
                        id: label.id,
                        base: label,
                        items: [label]
                    });
                }
            } else {
                const lastGroup = this.groupedLabels[this.groupedLabels.length - 1];
                if (lastGroup &&
                    !lastGroup.base.event_name &&
                    lastGroup.base.generation_datetime === label.generation_datetime &&
                    lastGroup.base.note_type === label.note_type &&
                    lastGroup.base.created_by_username === label.created_by_username) {
                    lastGroup.items.push(label);
                } else {
                    this.groupedLabels.push({
                        id: label.id,
                        base: label,
                        items: [label]
                    });
                }
            }
        });
    },

    renderGroupRow(group, isExpanded, allSelected, someSelected, isMaster, showDeleted) {
        const base = group.base;
        const count = group.items.length;
        const totalValue = group.items.reduce((sum, l) => sum + this.getLabelValue(l.note_type), 0);
        const maxId = Math.max(...group.items.map(l => l.id));
        const minId = Math.min(...group.items.map(l => l.id));
        const totalPrints = group.items.reduce((sum, l) => sum + (l.print_count || 0), 0);
        const allDeleted = group.items.length > 0 && group.items.every(l => !!l.deleted_at);
        const hasDeleted = group.items.some(l => !!l.deleted_at);

        let statusHtml = '';
        if (allDeleted) {
            statusHtml = '<span class="badge badge-error">🗑 Removido</span>';
        } else if (hasDeleted) {
            statusHtml = '<span class="badge badge-warning">⚠ Parcial</span>';
        } else {
            const activeItems = group.items.filter(l => !l.deleted_at);
            const allAguardando = activeItems.every(l => l.status === 'aguardando' || !l.status);
            const allConsumida = activeItems.every(l => l.status === 'consumida');
            const allReuso = activeItems.every(l => l.status === 'em reutilizacao');
            const allMontada = activeItems.every(l => l.status === 'montada');
            
            if (allAguardando) statusHtml = '<span class="badge" style="background: #95a5a6; color: white;">Aguardando</span>';
            else if (allConsumida) statusHtml = '<span class="badge badge-error">Consumida</span>';
            else if (allReuso) statusHtml = '<span class="badge badge-warning">Em Reutilização</span>';
            else if (allMontada) statusHtml = '<span class="badge badge-info">Montada</span>';
            else statusHtml = '<span class="badge" style="background: #7f8c8d; color: white;">Misto</span>';
        }

        return `
      <tr style=" font-size: 0.85rem; background-color: var(--bg-surface); border-left: 4px solid var(--primary-color);" 
           >
        <td style="text-align: center;">
          <input type="checkbox" 
                 ${allSelected ? 'checked' : ''} 
                 ${allDeleted ? 'disabled' : ''}
                 onchange="etiquetaModule.toggleGroupCheckbox(${group.id}, this)" 
                 title="Selecionar lote">
        </td>
        <td style="white-space: nowrap;" onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})"><strong>Lote #${minId}-${maxId}</strong></td>
        <td onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})">${base.event_name || '-'}</td>
        <td onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})"><strong>${base.note_type}</strong></td>
        <td onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})"><strong>${this.formatCurrency(totalValue)}</strong> <small>(${count}x)</small></td>
        <td onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})"><span class="badge" style="background:#555;">${count} códigos</span></td>
        <td style="text-align: center; line-height: 1.2;" onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})">${utils.formatDateTime(base.generation_datetime).replace(' ', '<br>')}</td>
        <td style="display: none;" onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})">${base.time_matches ? '✓ Sim' : '✗ Não'}</td>
        <td style="display: none;" onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})">${base.room_time ? utils.formatDateTime(base.room_time) : '-'}</td>
        <td onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})">${base.created_by_username}</td>
        <td onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})"><span class="badge" style="background: ${(base.source || 'desmontagem') === 'etiqueta' ? '#e67e22' : '#3498db'}; font-size: 0.7rem;">${(base.source || 'desmontagem') === 'etiqueta' ? 'Etiq.' : 'Desm.'}</span></td>
        ${isMaster ? `<td style="text-align: center; font-weight: 600;" onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})">${totalPrints}</td>` : ''}
        <td onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})">${statusHtml}</td>
        <td style="display: flex; gap: 0.3rem; flex-wrap: nowrap; justify-content: center; padding: 0.4rem;">
          ${!allDeleted ? `
          <button class="btn btn-info" style="padding: 0.4rem; display: inline-flex; align-items: center; justify-content: center;" onclick="etiquetaModule.printGroup(${group.id})" title="Visualizar Lote">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
              <circle cx="12" cy="12" r="3"></circle>
            </svg>
          </button>
          <button class="btn btn-warning" style="padding: 0.4rem; display: inline-flex; align-items: center; justify-content: center;" onclick="etiquetaModule.viewHistory(${base.id})" title="Ver Histórico do Lote">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline>
            </svg>
          </button>
          ${(isMaster || base.created_by === app.user.id || (base.status === 'consumida' || (base.items && base.items.some(x => x.status === 'consumida')))) ? `
          <button class="btn btn-danger" style="padding: 0.4rem; display: inline-flex; align-items: center; justify-content: center;" onclick="etiquetaModule.deleteGroup(${group.id})" title="Deletar Lote">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            </svg>
          </button>
          ` : ''}
          ` : ''}
          <button class="btn btn-secondary" style="padding: 0.4rem; display:flex; justify-content:center; align-items:center;" onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})" title="${isExpanded ? 'Retrair' : 'Expandir'}">
             <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                ${isExpanded ? '<polyline points="18 15 12 9 6 15"></polyline>' : '<polyline points="6 9 12 15 18 9"></polyline>'}
             </svg>
          </button>
        </td>
      </tr>
        `;
    },

    renderSingleRow(label, isMaster, showDeleted, isSubRow = false) {
        const value = this.getLabelValue(label.note_type);
        const isSelected = this.selectedIds.has(label.id);
        const isDeleted = !!label.deleted_at;
        const indentStr = isSubRow ? '<span style="display:inline-block; width: 1.5rem; text-align: right; margin-right: 0.5rem; color: var(--text-muted);">↳</span>' : '';
        const rowClass = `${isSelected ? 'row-selected' : ''} ${isDeleted ? 'row-deleted' : ''} ${isSubRow ? 'row-sub-item' : ''}`;
        
        let statusHtml = '';
        if (isDeleted) {
            statusHtml = `<span class="badge badge-error" title="Motivo: ${(label.deletion_reason || '').replace(/"/g, '&quot;')}&#10;Por: ${label.deleted_by_username || '?'}">🗑 Removida</span>`;
        } else {
            const st = label.status || 'aguardando';
            if (st === 'aguardando') statusHtml = '<span class="badge" style="background: #95a5a6; color: white;">Aguardando</span>';
            else if (st === 'consumida') statusHtml = '<span class="badge badge-error">Consumida</span>';
            else if (st === 'em reutilizacao') statusHtml = '<span class="badge badge-warning">Em Reutilização</span>';
            else if (st === 'montada') statusHtml = '<span class="badge badge-info">Montada</span>';
            else statusHtml = `<span class="badge" style="background: #7f8c8d; color: white; text-transform: capitalize;">${st}</span>`;
        }
        
        return `
      <tr class="${rowClass}" 
           style=" font-size: 0.85rem; ${isSubRow ? 'background-color: var(--bg-secondary);' : ''}">
        <td style="text-align: center;">
          <input type="checkbox" 
                 ${isSelected ? 'checked' : ''} 
                 ${isDeleted ? 'disabled' : ''}
                 onchange="etiquetaModule.toggleSelect(${label.id}, this)" 
                 title="Selecionar etiqueta #${label.id}">
        </td>
        <td style="white-space: nowrap;">${indentStr}#${label.id}</td>
        <td>${label.event_name || '-'}</td>
        <td><strong>${label.note_type}</strong></td>
        <td style="white-space: nowrap;">${this.formatCurrency(value)}</td>
        <td><small>${label.code || '-'}</small></td>
        <td style="text-align: center; line-height: 1.2;">${utils.formatDateTime(label.generation_datetime).replace(' ', '<br>')}</td>
        <td style="display: none;">${label.time_matches ? '✓ Sim' : '✗ Não'}</td>
        <td style="display: none;">${label.room_time ? utils.formatDateTime(label.room_time) : '-'}</td>
        <td>${label.created_by_username}</td>
        <td><span class="badge" style="background: ${(label.source || 'desmontagem') === 'etiqueta' ? '#e67e22' : '#3498db'}; font-size: 0.7rem;">${(label.source || 'desmontagem') === 'etiqueta' ? 'Etiq.' : 'Desm.'}</span></td>
        ${isMaster ? `<td style="text-align: center; font-weight: 600;">${label.print_count || 0}</td>` : ''}
        <td>${statusHtml}</td>
        <td style="display: flex; gap: 0.3rem; flex-wrap: nowrap; justify-content: center; padding: 0.4rem;">
          ${!isDeleted ? `
          <button class="btn btn-info" style="padding: 0.4rem; display: inline-flex; align-items: center; justify-content: center;" onclick="etiquetaModule.printLabel(${label.id})" title="Visualizar">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
              <circle cx="12" cy="12" r="3"></circle>
            </svg>
          </button>
          ${label.code ? `
          <button class="btn btn-secondary" style="padding: 0.4rem; display: inline-flex; align-items: center; justify-content: center;" onclick="app.copyToClipboard('${label.code}'); event.stopPropagation();" title="Copiar código">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
            </svg>
          </button>
          ` : ''}
          ` : ''}
          <button class="btn btn-warning" style="padding: 0.4rem; display: inline-flex; align-items: center; justify-content: center;" onclick="etiquetaModule.viewHistory(${label.id})" title="Ver Histórico">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline>
              </svg>
          </button>
          <button class="btn btn-secondary" style="padding: 0.4rem; display: inline-flex; align-items: center; justify-content: center;" onclick="labelEditor.openModal(${label.id})" title="Editar">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
            </button>
          ${(!isDeleted && (isMaster || label.created_by === app.user.id || label.status === 'consumida')) ? `
            
            
            
            <button class="btn btn-danger" style="padding: 0.4rem; display: inline-flex; align-items: center; justify-content: center;" onclick="etiquetaModule.deleteLabel(${label.id})" title="Deletar">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="3 6 5 6 21 6"></polyline>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
              </svg>
            </button>
          ` : ''}
          ${isMaster && isDeleted ? `
            <button class="btn btn-success" style="padding: 0.4rem; display: inline-flex; align-items: center; justify-content: center;" onclick="etiquetaModule.restoreLabel(${label.id})" title="Restaurar">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="1 4 1 10 7 10"></polyline>
                <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path>
              </svg>
            </button>
          ` : ''}
        </td>
      </tr>
        `;
    },

    loadMore() {
        this.currentPage++;
        this.renderLabels();
    },

    renderLabels() {
        const tbody = document.getElementById('etq-labelsTableBody');
        const isMaster = app.user.role === 'master';
        const showDeleted = document.getElementById('etq-filterDeleted') ? document.getElementById('etq-filterDeleted').value === 'true' : false;

        const printCountHeader = document.getElementById('etq-printCountHeader');
        if (printCountHeader) printCountHeader.style.display = isMaster ? '' : 'none';

        const colSpan = isMaster ? 15 : 13;
        if (this.labels.length === 0) {
            tbody.innerHTML = `<tr><td colspan="${colSpan}" class="text-center text-muted">Nenhuma etiqueta encontrada</td></tr>`;
            return;
        }

        let html = '';

        this.groupedLabels.slice(0, this.currentPage * this.itemsPerPage).forEach((group) => {
            if (group.items.length === 1) {
                html += this.renderSingleRow(group.items[0], isMaster, showDeleted, false);
            } else {
                const isExpanded = this.expandedGroups.has(group.id);
                const activeItems = group.items.filter(l => !l.deleted_at);
                const someSelected = activeItems.some(l => this.selectedIds.has(l.id));
                const allSelected = activeItems.length > 0 && activeItems.every(l => this.selectedIds.has(l.id));

                html += this.renderGroupRow(group, isExpanded, allSelected, someSelected, isMaster, showDeleted);

                if (isExpanded) {
                    group.items.forEach(item => {
                        html += this.renderSingleRow(item, isMaster, showDeleted, true);
                    });
                }
            }
        });

        if (this.currentPage * this.itemsPerPage < this.groupedLabels.length) {
            html += `<tr>
                <td colspan="${colSpan}" style="text-align: center; padding: 1.5rem;">
                    <button class="btn btn-secondary" style="padding: 0.5rem 2rem; font-weight: bold;" onclick="etiquetaModule.loadMore()">Carregar mais...</button>
                </td>
            </tr>`;
        }

        tbody.innerHTML = html;
        this.updateSelectAllCheckbox();
    },

    // === Seleção ===
    toggleGroupExpand(event, groupId) {
        event.stopPropagation();
        if (this.expandedGroups.has(groupId)) this.expandedGroups.delete(groupId);
        else this.expandedGroups.add(groupId);
        this.renderLabels();
    },

    toggleGroupSelect(event, groupId) {
        const tag = event.target.tagName.toLowerCase();
        if (tag === 'button' || tag === 'input' || tag === 'a' || tag === 'svg' || tag === 'path' || event.target.closest('button')) return;
        const group = this.groupedLabels.find(g => g.id === groupId);
        if (!group) return;
        const activeItems = group.items.filter(l => !l.deleted_at);
        const allSelected = activeItems.length > 0 && activeItems.every(l => this.selectedIds.has(l.id));
        if (allSelected) activeItems.forEach(l => this.selectedIds.delete(l.id));
        else activeItems.forEach(l => this.selectedIds.add(l.id));
        this.renderLabels();
        this.updateSelectionSum();
    },

    toggleGroupCheckbox(groupId, checkbox) {
        const group = this.groupedLabels.find(g => g.id === groupId);
        if (!group) return;
        const activeItems = group.items.filter(l => !l.deleted_at);
        if (checkbox.checked) activeItems.forEach(l => this.selectedIds.add(l.id));
        else activeItems.forEach(l => this.selectedIds.delete(l.id));
        this.renderLabels();
        this.updateSelectionSum();
    },

    toggleRowSelect(event, labelId) {
        const tag = event.target.tagName.toLowerCase();
        if (tag === 'button' || tag === 'input' || tag === 'a' || tag === 'svg' || tag === 'path' || event.target.closest('button')) return;
        if (this.selectedIds.has(labelId)) this.selectedIds.delete(labelId);
        else this.selectedIds.add(labelId);
        this.renderLabels();
        this.updateSelectionSum();
    },

    toggleSelect(labelId, checkbox) {
        if (checkbox.checked) this.selectedIds.add(labelId);
        else this.selectedIds.delete(labelId);
        const row = checkbox.closest('tr');
        if (row) row.classList.toggle('row-selected', checkbox.checked);
        this.updateSelectAllCheckbox();
        this.updateSelectionSum();
    },

    toggleSelectAll(headerCheckbox) {
        if (headerCheckbox.checked) {
            this.labels.forEach(label => { if (!label.deleted_at) this.selectedIds.add(label.id); });
        } else {
            this.selectedIds.clear();
        }
        this.renderLabels();
        this.updateSelectionSum();
    },

    updateSelectAllCheckbox() {
        const selectAll = document.getElementById('etq-selectAllLabels');
        if (!selectAll || this.labels.length === 0) return;
        const activeLabels = this.labels.filter(l => !l.deleted_at);
        const allSelected = activeLabels.length > 0 && activeLabels.every(l => this.selectedIds.has(l.id));
        const someSelected = activeLabels.some(l => this.selectedIds.has(l.id));
        selectAll.checked = allSelected;
        selectAll.indeterminate = someSelected && !allSelected;
    },

    updateSelectionSum() {
        const panel = document.getElementById('etq-selectionSumPanel');
        const countEl = document.getElementById('etq-selectionCount');
        const totalEl = document.getElementById('etq-selectionTotal');

        if (this.selectedIds.size === 0) {
            if (panel) panel.classList.add('hidden');
            if (totalEl) totalEl.textContent = 'R$ 0,00';
            if (countEl) countEl.textContent = '0';
            return;
        }

        let total = 0;
        let count = 0;
        this.labels.forEach(label => {
            if (this.selectedIds.has(label.id)) {
                total += this.getLabelValue(label.note_type);
                count++;
            }
        });

        if (countEl) countEl.textContent = count;
        if (totalEl) totalEl.textContent = this.formatCurrency(total);
        if (panel) panel.classList.remove('hidden');
    },

    clearSelection() {
        this.selectedIds.clear();
        this.renderLabels();
        this.updateSelectionSum();
        const selectAll = document.getElementById('etq-selectAllLabels');
        if (selectAll) selectAll.checked = false;
    },

    setQuickDate(period) {
        const today = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const formatDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        
        let startDate = '';
        let endDate = '';

        if (period === 'hoje') {
            startDate = formatDate(today);
            endDate = formatDate(today);
        } else if (period === 'semana') {
            const dayOfWeek = today.getDay();
            const startOfWeek = new Date(today);
            startOfWeek.setDate(today.getDate() - dayOfWeek);
            startDate = formatDate(startOfWeek);
            endDate = formatDate(today);
        } else if (period === 'mes') {
            const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
            startDate = formatDate(startOfMonth);
            endDate = formatDate(today);
        } else if (period === 'ano') {
            const startOfYear = new Date(today.getFullYear(), 0, 1);
            startDate = formatDate(startOfYear);
            endDate = formatDate(today);
        } else {
            // 'todas' - limpar datas
            startDate = '';
            endDate = '';
        }

        document.getElementById('etq-filterStartDate').value = startDate;
        document.getElementById('etq-filterEndDate').value = endDate;

        // Atualizar visual dos botões
        document.querySelectorAll('.etq-quick-date-btn').forEach(btn => {
            if (btn.dataset.period === period) {
                btn.style.background = 'var(--primary)';
                btn.style.color = 'white';
                btn.style.borderColor = 'var(--primary)';
            } else {
                btn.style.background = 'var(--bg-surface)';
                btn.style.color = 'var(--text-color)';
                btn.style.borderColor = 'var(--border-color)';
            }
        });

        this.loadLabels();
    },

    initDefaultDateFilter() {
        this.setQuickDate('hoje');
    },

    applyFilters() {
        if (this.filterTimeout) clearTimeout(this.filterTimeout);
        this.filterTimeout = setTimeout(() => { this.loadLabels(); }, 300);
    },

    // === Exclusão ===
    deleteLabel(id) {
        if (app.user.role === 'master') {
            if (!confirm('Tem certeza que deseja deletar esta etiqueta permanentemente?')) return;
            this.executeDelete(id, null);
        } else {
            this.deleteLabelId = id;
            this.deleteGroupId = null;
            document.getElementById('etq-deleteReason').value = '';
            document.getElementById('etq-deleteReasonError').classList.add('hidden');
            document.getElementById('etq-deleteReasonModal').classList.add('active');
        }
    },

    deleteGroup(groupId) {
        const group = this.groupedLabels.find(g => g.id === groupId);
        if (!group) return;
        const activeItems = group.items.filter(l => !l.deleted_at);
        if (activeItems.length === 0) return;

        if (app.user.role === 'master') {
            if (!confirm(`Tem certeza que deseja deletar permanentemente as ${activeItems.length} etiquetas deste lote?`)) return;
            Promise.all(activeItems.map(l => this.executeDelete(l.id, null, false)))
                .then(() => this.loadLabels());
        } else {
            this.deleteGroupId = groupId;
            this.deleteLabelId = null;
            document.getElementById('etq-deleteReason').value = '';
            document.getElementById('etq-deleteReasonError').classList.add('hidden');
            document.getElementById('etq-deleteReasonModal').classList.add('active');
        }
    },

    closeDeleteModal() {
        document.getElementById('etq-deleteReasonModal').classList.remove('active');
        this.deleteLabelId = null;
    },

    async confirmDelete() {
        const reason = document.getElementById('etq-deleteReason').value.trim();
        if (!reason) {
            const errorEl = document.getElementById('etq-deleteReasonError');
            errorEl.textContent = 'A justificativa é obrigatória.';
            errorEl.classList.remove('hidden');
            return;
        }
        if (this.deleteGroupId) {
            const group = this.groupedLabels.find(g => g.id === this.deleteGroupId);
            if (group) {
                const activeItems = group.items.filter(l => !l.deleted_at);
                await Promise.all(activeItems.map(l => this.executeDelete(l.id, reason, false)));
                this.loadLabels();
            }
        } else if (this.deleteLabelId) {
            await this.executeDelete(this.deleteLabelId, reason, true);
        }
        this.closeDeleteModal();
    },

    async executeDelete(id, reason, reload = true) {
        try {
            const response = await app.apiRequest(`/api/labels/${id}`, {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ reason })
            });
            if (response.ok) {
                this.selectedIds.delete(id);
                if (reload) this.loadLabels();
            } else {
                const data = await response.json();
                console.error('Erro ao deletar etiqueta:', data.error);
                if (reload) alert('Erro ao deletar etiqueta: ' + data.error);
            }
        } catch (error) {
            console.error('Erro ao deletar etiqueta:', error);
            if (reload) alert('Erro ao deletar etiqueta');
        }
    },

    async restoreLabel(id) {
        if (!confirm('Restaurar esta etiqueta?')) return;
        try {
            const response = await app.apiRequest(`/api/labels/${id}/restore`, { method: 'POST' });
            if (response.ok) this.loadLabels();
            else { const data = await response.json(); alert('Erro ao restaurar: ' + data.error); }
        } catch (error) { console.error('Erro ao restaurar etiqueta:', error); }
    },

    // === Impressão ===
    async printLabel(id) {
        const label = this.labels.find(l => l.id === id);
        if (label) {
            try {
                const response = await app.apiRequest(`/api/labels/${id}/print`, { method: 'POST' });
                if (response.ok) {
                    const data = await response.json();
                    label.print_count = data.print_count;
                    this.renderLabels();
                }
            } catch (error) { console.error('Erro ao registrar impressão:', error); }
            labelEditor.printLabel(label);
        }
    },

    async printGroup(groupId) {
        const group = this.groupedLabels.find(g => g.id === groupId);
        if (!group) return;
        const activeItems = group.items.filter(l => !l.deleted_at);
        if (activeItems.length === 0) return;
        try {
            await Promise.all(activeItems.map(label => 
                app.apiRequest(`/api/labels/${label.id}/print`, { method: 'POST' })
                    .then(res => res.ok ? res.json() : null)
                    .then(data => { if(data){ label.print_count = data.print_count; } })
            ));
            this.renderLabels();
        } catch (error) { console.error('Erro ao registrar impressão do lote:', error); }
        labelEditor.printLabel(activeItems);
    },

    // === Criação de etiqueta (abre modal dedicado) ===
    
    async viewHistory(id) {
        try {
            const response = await app.apiRequest(`/api/labels/${id}/history`);
            if (response.ok) {
                const data = await response.json();
                const logs = Array.isArray(data) ? data : data.logs;
                const currentCode = data.currentCode;

                const tbody = document.getElementById('labelHistoryTableBody');
                document.getElementById('labelHistoryModalTitle').textContent = `Histórico de Transações #${id}`;
                
                // Exibir código atual válido
                if (currentCode) {
                    const thead = tbody.previousElementSibling; // O thead da tabela
                    if (thead && !document.getElementById('currentActiveCodeRow')) {
                        const tr = document.createElement('tr');
                        tr.id = 'currentActiveCodeRow';
                        tr.style.background = 'rgba(46,204,113,0.15)';
                        tr.innerHTML = `<td colspan="4" style="text-align: center; padding: 0.8rem; border-bottom: 2px solid var(--border-color);">
                            <span style="font-size: 0.85rem; color: var(--text-muted);">CÓDIGO ATUAL VÁLIDO</span><br>
                            <span style="font-size: 1.1rem; font-family: monospace; font-weight: bold; color: var(--success-color); letter-spacing: 1px;">${currentCode}</span>
                        </td>`;
                        thead.parentNode.insertBefore(tr, thead.nextSibling);
                    } else if (document.getElementById('currentActiveCodeRow')) {
                        document.getElementById('currentActiveCodeRow').querySelector('span:nth-of-type(2)').textContent = currentCode;
                    }
                } else if (document.getElementById('currentActiveCodeRow')) {
                    document.getElementById('currentActiveCodeRow').remove();
                }

                if (!logs || logs.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="4" class="text-center">Nenhum histórico encontrado</td></tr>';
                } else {
                    tbody.innerHTML = logs.map((entry, idx) => {
                        let desc = entry.action || entry.code || '';
                        let acaoHtml = desc;
                        const lowerDesc = desc.toLowerCase();
                        
                        if (lowerDesc.includes('montada em')) {
                            acaoHtml = `<span style="color: var(--primary); font-weight: bold;">📦 ${desc}</span>`;
                        } else if (lowerDesc.includes('desmontagem') || lowerDesc.includes('desmontada')) {
                            acaoHtml = `<span style="color: #3498db; font-weight: bold;">🔨 ${desc}</span>`;
                        } else if (lowerDesc === 'create') {
                            acaoHtml = `<span style="color: var(--success-color); font-weight: bold;">✨ Etiqueta Gerada</span>`;
                        } else if (lowerDesc === 'print' || lowerDesc === 'reprint') {
                            acaoHtml = `<span style="color: var(--warning-color); font-weight: bold;">🖨️ Impressão/Reimpressão</span>`;
                        } else if (lowerDesc === 'delete' || lowerDesc === 'deleted') {
                            acaoHtml = `<span style="color: var(--error-color); font-weight: bold;">🗑️ Excluída</span>`;
                        } else if (lowerDesc === 'restore' || lowerDesc === 'restored') {
                            acaoHtml = `<span style="color: var(--success-color); font-weight: bold;">♻️ Restaurada</span>`;
                        } else if (lowerDesc === 'update' || lowerDesc === 'updated') {
                            acaoHtml = `<span style="color: #9b59b6; font-weight: bold;">✏️ Atualizada</span>`;
                        }

                        const isLatestBarcode = entry.barcode && entry.barcode === currentCode;

                        return `
                        <tr style="${idx === 0 ? 'background: rgba(255,255,255,0.02);' : ''}">
                            <td style="word-break: break-word; padding: 0.8rem 0.5rem;">
                                <div>${acaoHtml} ${idx === 0 ? '<span class="badge badge-success" style="margin-left: 0.5rem; font-size: 0.6rem;">Mais Recente</span>' : ''}</div>
                                ${entry.barcode ? `<div style="font-family: monospace; font-size: 0.85rem; color: ${isLatestBarcode ? 'var(--success-color)' : 'var(--text-muted)'}; margin-top: 4px; ${isLatestBarcode ? 'font-weight: bold;' : 'text-decoration: line-through; opacity: 0.6;'}">${entry.barcode}</div>` : ''}
                            </td>
                            <td style="padding: 0.8rem 0.5rem; white-space: nowrap;">${entry.eventName ? `<span style="color: var(--primary); font-weight: 500;">${entry.eventName}</span>` : '<span style="color: var(--text-muted);">-</span>'}</td>
                            <td style="padding: 0.8rem 0.5rem;">${utils.formatDateTime(entry.date)}</td>
                            <td style="padding: 0.8rem 0.5rem;">${entry.username || 'Sistema'}</td>
                        </tr>`;
                    }).join('');
                }
                
                document.getElementById('labelHistoryModal').classList.add('active');
            } else {
                alert('Erro ao buscar histórico');
            }
        } catch (error) {
            console.error('Erro ao buscar historico:', error);
            alert('Erro de conexão ao buscar histórico');
        }
    },

    closeHistoryModal() {
        document.getElementById('labelHistoryModal').classList.remove('active');
    },

    openCreateModal() {
        labelEditor.openModal(null, 'etiqueta');
    }
};
