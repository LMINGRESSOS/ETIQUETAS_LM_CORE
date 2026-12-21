// Componente de Dashboard de Etiquetas
const dashboard = {
    labels: [],
    groupedLabels: [],
    selectedIds: new Set(),
    expandedGroups: new Set(),
    filterTimeout: null,
    deleteLabelId: null, // ID da etiqueta sendo deletada (para modal de justificativa)
    deleteGroupId: null, // ID do grupo (lote) sendo deletado

    // Mapeia tipo de nota para valor em reais (delegado para utils centralizado)
    getLabelValue(type) {
        if (typeof utils !== 'undefined' && typeof utils.getLabelValue === 'function') {
            return utils.getLabelValue(type);
        }
        if (!type) return 0;
        type = String(type).toLowerCase();
        if (type === '2') return 200;
        if (type === '5' || type === '10') return 300;
        if (type === 'bloco') return 250;
        if (type === 'moedas' || type === 'moeda') return 50;
        if (type === 'moedas_miudas' || type === 'moedas miudas') return 10;
        return 0;
    },

    formatCurrency(value) {
        if (typeof utils !== 'undefined' && typeof utils.formatCurrency === 'function') {
            return utils.formatCurrency(value);
        }
        return (Number(value) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    },

    async loadLabels() {
        try {
            const noteType = document.getElementById('filterNoteType').value;
            const startDate = document.getElementById('filterStartDate').value;
            const endDate = document.getElementById('filterEndDate').value;
            const userId = document.getElementById('filterUser') ? document.getElementById('filterUser').value : '';
            const search = document.getElementById('filterSearch').value;
            const showDeleted = document.getElementById('filterDeleted') ? document.getElementById('filterDeleted').value : 'false';

            let url = '/api/labels?';
            const params = new URLSearchParams();
            params.append('view', 'desmontagem');

            if (noteType) params.append('note_type', noteType);
            if (startDate) params.append('start_date', startDate);
            if (endDate) params.append('end_date', endDate);
            if (userId) params.append('created_by', userId);
            if (search) params.append('search', search);
            if (showDeleted === 'true') params.append('show_deleted', 'true');

            const response = await app.apiRequest(url + params.toString());

            if (response.ok) {
                this.labels = await response.json();
                // Limpar seleções que já não existem na lista filtrada
                const currentIds = new Set(this.labels.map(l => l.id));
                for (const id of this.selectedIds) {
                    if (!currentIds.has(id)) {
                        this.selectedIds.delete(id);
                    }
                }
                this.buildGroups();
                this.renderLabels();
                this.updateSelectionSum();
            } else {
                console.error('Erro ao carregar etiquetas');
            }
        } catch (error) {
            console.error('Erro ao carregar etiquetas:', error);
        }
    },

    async loadUsersForFilter() {
        if (app.user.role !== 'master') return;

        const filterUser = document.getElementById('filterUser');
        if (!filterUser) return;

        // Mostrar filtro de deletados e usuários para master
        const filterUserContainer = document.getElementById('filterUserContainer');
        const filterDeletedContainer = document.getElementById('filterDeletedContainer');
        if (filterUserContainer) filterUserContainer.classList.remove('hidden');
        if (filterDeletedContainer) filterDeletedContainer.classList.remove('hidden');

        try {
            const response = await app.apiRequest('/api/users');
            if (response.ok) {
                const users = await response.json();
                const currentVal = filterUser.value;
                filterUser.innerHTML = '<option value="">Todos os Usuários</option>' +
                    users.map(u => `<option value="${u.id}">${app.escapeHtml(u.username)}</option>`).join('');
                filterUser.value = currentVal;
            }
        } catch (error) {
            console.error('Erro ao carregar usuários para filtro:', error);
        }
    },

    buildGroups() {
        this.groupedLabels = [];
        const eventGroups = {}; // map event key -> index in groupedLabels

        this.labels.forEach((label) => {
            if (label.event_name) {
                // Agrupar pelo event_id (UUID) ou nome do evento como fallback + note_type
                const groupKey = (label.event_id || label.event_name) + '_' + (label.note_type || '');
                if (eventGroups[groupKey] !== undefined) {
                    this.groupedLabels[eventGroups[groupKey]].items.push(label);
                } else {
                    eventGroups[groupKey] = this.groupedLabels.length;
                    this.groupedLabels.push({
                        id: label.id,
                        base: label,
                        items: [label]
                    });
                }
            } else {
                // Lógica original: agrupar consecutivos com mesmo datetime + tipo + usuário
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
        
        const activeItems = group.items.filter(l => !l.deleted_at);
        const allDesfeitas = activeItems.length > 0 && activeItems.every(l => l.status === 'desfeita');
        const allReutilizacao = activeItems.length > 0 && activeItems.every(l => l.status === 'em reutilizacao');
        const allMontada = activeItems.length > 0 && activeItems.every(l => l.status === 'montada');
        const allConsumida = activeItems.length > 0 && activeItems.every(l => l.status === 'consumida');
        const someDesfeitas = activeItems.some(l => l.status === 'desfeita');
        const someReutilizacao = activeItems.some(l => l.status === 'em reutilizacao');

        let lifecycleBadge = '';
        if (!allDeleted) {
            if (allDesfeitas) lifecycleBadge = '<span class="badge" style="background-color: var(--warning-color); color: white; padding: 2px 6px; font-size: 0.7rem; margin-left: 0.5rem;">⚠️ Lote Desfeito</span>';
            else if (allConsumida) lifecycleBadge = '<span class="badge badge-error" style="padding: 2px 6px; font-size: 0.7rem; margin-left: 0.5rem;">❌ Consumido</span>';
            else if (allReutilizacao) lifecycleBadge = '<span class="badge badge-warning" style="padding: 2px 6px; font-size: 0.7rem; margin-left: 0.5rem;">🔄 Em Reutilização</span>';
            else if (allMontada) lifecycleBadge = '<span class="badge badge-info" style="padding: 2px 6px; font-size: 0.7rem; margin-left: 0.5rem;">📦 Montado</span>';
            else if (someDesfeitas || someReutilizacao) lifecycleBadge = '<span class="badge badge-secondary" style="padding: 2px 6px; font-size: 0.7rem; margin-left: 0.5rem;">Misto</span>';
        }

        return `
      <tr style="cursor: pointer; background-color: var(--bg-surface); border-left: 4px solid var(--primary-color);" 
          onclick="dashboard.toggleGroupSelect(event, ${group.id})" >
        <td style="text-align: center;">
          <input type="checkbox" 
                 ${allSelected ? 'checked' : ''} 
                 ${allDeleted ? 'disabled' : ''}
                 onchange="dashboard.toggleGroupCheckbox(${group.id}, this)" 
                 title="Selecionar lote">
        </td>
        <td style="white-space: nowrap;" onclick="dashboard.toggleGroupExpand(event, ${group.id})"><strong>Lote #${minId}-${maxId}</strong></td>
        <td onclick="dashboard.toggleGroupExpand(event, ${group.id})">${base.event_name ? app.escapeHtml(base.event_name) : '-'}</td>
        <td onclick="dashboard.toggleGroupExpand(event, ${group.id})"><strong>${base.note_type}</strong>${lifecycleBadge}</td>
        <td onclick="dashboard.toggleGroupExpand(event, ${group.id})"><strong>${this.formatCurrency(totalValue)}</strong> <small>(${count}x)</small></td>
        <td onclick="dashboard.toggleGroupExpand(event, ${group.id})"><span class="badge" style="background:#555;">${count} códigos</span></td>
        <td style="white-space: nowrap;" onclick="dashboard.toggleGroupExpand(event, ${group.id})">${utils.formatDateTime(base.generation_datetime)}</td>
        <td style="display: none;" onclick="dashboard.toggleGroupExpand(event, ${group.id})">${base.time_matches ? '✓ Sim' : '✗ Não'}</td>
        <td style="display: none;" onclick="dashboard.toggleGroupExpand(event, ${group.id})">${base.room_time ? utils.formatDateTime(base.room_time) : '-'}</td>
        <td onclick="dashboard.toggleGroupExpand(event, ${group.id})">${app.escapeHtml(base.created_by_username)}</td>
        ${isMaster ? `<td style="text-align: center; font-weight: 600;" onclick="dashboard.toggleGroupExpand(event, ${group.id})">${totalPrints}</td>` : ''}
        ${isMaster && showDeleted ? `
          <td onclick="dashboard.toggleGroupExpand(event, ${group.id})">
            ${allDeleted
                        ? `<span class="badge badge-error">🗑 Todos Removidos</span>`
                        : (hasDeleted ? `<span class="badge badge-warning">⚠ Parcial</span>` : '<span class="badge badge-success">✓ Ativos</span>')
                    }
          </td>
        ` : ''}
        <td style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
          ${!allDeleted ? `
          <button class="btn btn-info" style="padding: 0.5rem; display: inline-flex; align-items: center; justify-content: center;" onclick="dashboard.printGroup(${group.id})" title="Visualizar Lote">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
              <circle cx="12" cy="12" r="3"></circle>
            </svg>
          </button>
          <button class="btn btn-danger" style="padding: 0.5rem 1rem; font-size: 0.875rem;" onclick="dashboard.deleteGroup(${group.id})" title="Deletar Lote ">
            Deletar
          </button>
          ` : ''}
          <button class="btn btn-secondary" style="padding: 0.5rem 1rem; display:flex; justify-content:space-between; align-items:center;" onclick="dashboard.toggleGroupExpand(event, ${group.id})">
             ${isExpanded ? 'Retrair ⮝' : 'Expandir ⮟'}
          </button>
        </td>
      </tr>
        `;
    },

    renderSingleRow(label, isMaster, showDeleted, isSubRow = false) {
        const value = this.getLabelValue(label.note_type);
        const isSelected = this.selectedIds.has(label.id);
        const isDeleted = !!label.deleted_at;

        let lifecycleBadge = '';
        if (!isDeleted) {
            if (label.status === 'desfeita') lifecycleBadge = '<span class="badge" style="background-color: var(--warning-color); color: white; padding: 2px 6px; font-size: 0.7rem; margin-left: 0.5rem;">⚠️ Desfeita</span>';
            else if (label.status === 'consumida') lifecycleBadge = '<span class="badge badge-error" style="padding: 2px 6px; font-size: 0.7rem; margin-left: 0.5rem;">❌ Consumida</span>';
            else if (label.status === 'em reutilizacao') lifecycleBadge = '<span class="badge badge-warning" style="padding: 2px 6px; font-size: 0.7rem; margin-left: 0.5rem;">🔄 Em Reutilização</span>';
            else if (label.status === 'montada') lifecycleBadge = '<span class="badge badge-info" style="padding: 2px 6px; font-size: 0.7rem; margin-left: 0.5rem;">📦 Montada</span>';
        }

        const indentStr = isSubRow ? '<span style="display:inline-block; width: 1.5rem; text-align: right; margin-right: 0.5rem; color: var(--text-muted);">↳</span>' : '';
        const rowClass = `${isSelected ? 'row-selected' : ''} ${isDeleted ? 'row-deleted' : ''} ${isSubRow ? 'row-sub-item' : ''}`;
        
        return `
      <tr class="${rowClass}" 
          onclick="dashboard.toggleRowSelect(event, ${label.id})" style="cursor: pointer; ${isSubRow ? 'background-color: var(--bg-secondary);' : ''}">
        <td style="text-align: center;">
          <input type="checkbox" 
                 ${isSelected ? 'checked' : ''} 
                 ${isDeleted ? 'disabled' : ''}
                 onchange="dashboard.toggleSelect(${label.id}, this)" 
                 title="Selecionar etiqueta #${label.id}">
        </td>
        <td style="white-space: nowrap;">${indentStr}#${label.id}</td>
        <td>${label.event_name ? app.escapeHtml(label.event_name) : '-'}</td>
        <td><strong>${label.note_type}</strong>${lifecycleBadge}</td>
        <td style="white-space: nowrap;">${this.formatCurrency(value)}</td>
        <td><small>${label.code || '-'}</small></td>
        <td style="white-space: nowrap;">${utils.formatDateTime(label.generation_datetime)}</td>
        <td style="display: none;">${label.time_matches ? '✓ Sim' : '✗ Não'}</td>
        <td style="display: none;">${label.room_time ? utils.formatDateTime(label.room_time) : '-'}</td>
        <td>${app.escapeHtml(label.created_by_username)}</td>
        ${isMaster ? `<td style="text-align: center; font-weight: 600;">${label.print_count || 0}</td>` : ''}
        ${isMaster && showDeleted ? `
          <td>
            ${isDeleted
                        ? `<span class="badge badge-error" title="Motivo: ${(label.deletion_reason || '').replace(/"/g, '&quot;')}&#10;Por: ${label.deleted_by_username || '?'}">🗑 Removida</span>`
                        : '<span class="badge badge-success">✓ Ativa</span>'
                    }
          </td>
        ` : ''}
        <td style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
          ${!isDeleted ? `
          <button class="btn btn-info" style="padding: 0.5rem; display: inline-flex; align-items: center; justify-content: center;" onclick="dashboard.printLabel(${label.id})" title="Visualizar">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
              <circle cx="12" cy="12" r="3"></circle>
            </svg>
          </button>
          ${label.code ? `
          <button class="btn btn-secondary" style="padding: 0.5rem; display: inline-flex; align-items: center; justify-content: center;" onclick="app.copyToClipboard('${label.code}'); event.stopPropagation();" title="Copiar código">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
            </svg>
          </button>
          ` : ''}
          ` : ''}
          ${(!isDeleted && (isMaster || label.created_by === app.user.id || label.status === 'consumida')) ? `
          <button class="btn btn-secondary" style="padding: 0.5rem 1rem; font-size: 0.875rem;" onclick="labelEditor.openModal(${label.id})">
            Editar
          </button>
          <button class="btn btn-danger" style="padding: 0.5rem 1rem; font-size: 0.875rem;" onclick="dashboard.deleteLabel(${label.id})">
            Deletar
          </button>
          ` : ''}
          ${isMaster && isDeleted ? `
            <button class="btn btn-success" style="padding: 0.5rem 1rem; font-size: 0.875rem;" onclick="dashboard.restoreLabel(${label.id})">
              Restaurar
            </button>
          ` : ''}
        </td>
      </tr>
        `;
    },

    renderLabels() {
        const tbody = document.getElementById('labelsTableBody');
        const isMaster = app.user.role === 'master';
        const showDeleted = document.getElementById('filterDeleted') ? document.getElementById('filterDeleted').value === 'true' : false;

        // Mostrar/ocultar coluna de Impressões e Status no cabeçalho
        const printCountHeader = document.getElementById('printCountHeader');
        if (printCountHeader) printCountHeader.style.display = isMaster ? '' : 'none';

        const statusHeader = document.getElementById('statusHeader');
        if (statusHeader) {
            if (isMaster && showDeleted) {
                statusHeader.classList.remove('hidden');
            } else {
                statusHeader.classList.add('hidden');
            }
        }

        const colSpan = isMaster ? 14 : 12;
        if (this.labels.length === 0) {
            tbody.innerHTML = `<tr><td colspan="${colSpan}" class="text-center text-muted">Nenhuma etiqueta encontrada</td></tr>`;
            return;
        }

        let html = '';

        this.groupedLabels.forEach((group) => {
            if (group.items.length === 1) {
                html += this.renderSingleRow(group.items[0], isMaster, showDeleted, false);
            } else {
                const isExpanded = this.expandedGroups.has(group.id);
                // Active items only (not deleted)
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

        tbody.innerHTML = html;

        // Atualizar estado do "Selecionar Todos"
        this.updateSelectAllCheckbox();
    },

    // === Lógica de Seleção / Agrupamento ===

    toggleGroupExpand(event, groupId) {
        event.stopPropagation();
        if (this.expandedGroups.has(groupId)) {
            this.expandedGroups.delete(groupId);
        } else {
            this.expandedGroups.add(groupId);
        }
        this.renderLabels();
    },

    toggleGroupSelect(event, groupId) {
        const tag = event.target.tagName.toLowerCase();
        if (tag === 'button' || tag === 'input' || tag === 'a' || tag === 'svg' || tag === 'path' || event.target.closest('button')) return;

        const group = this.groupedLabels.find(g => g.id === groupId);
        if (!group) return;

        const activeItems = group.items.filter(l => !l.deleted_at);
        const allSelected = activeItems.length > 0 && activeItems.every(l => this.selectedIds.has(l.id));

        if (allSelected) {
            activeItems.forEach(l => this.selectedIds.delete(l.id));
        } else {
            activeItems.forEach(l => this.selectedIds.add(l.id));
        }

        this.renderLabels();
        this.updateSelectionSum();
    },

    toggleGroupCheckbox(groupId, checkbox) {
        const group = this.groupedLabels.find(g => g.id === groupId);
        if (!group) return;

        const activeItems = group.items.filter(l => !l.deleted_at);

        if (checkbox.checked) {
            activeItems.forEach(l => this.selectedIds.add(l.id));
        } else {
            activeItems.forEach(l => this.selectedIds.delete(l.id));
        }

        this.renderLabels();
        this.updateSelectionSum();
    },

    toggleRowSelect(event, labelId) {
        // Ignorar cliques em botões, inputs e links
        const tag = event.target.tagName.toLowerCase();
        if (tag === 'button' || tag === 'input' || tag === 'a' || tag === 'svg' || tag === 'path' || event.target.closest('button')) return;

        if (this.selectedIds.has(labelId)) {
            this.selectedIds.delete(labelId);
        } else {
            this.selectedIds.add(labelId);
        }
        this.renderLabels();
        this.updateSelectionSum();
    },

    toggleSelect(labelId, checkbox) {
        if (checkbox.checked) {
            this.selectedIds.add(labelId);
        } else {
            this.selectedIds.delete(labelId);
        }
        const row = checkbox.closest('tr');
        if (row) {
            row.classList.toggle('row-selected', checkbox.checked);
        }
        this.updateSelectAllCheckbox();
        this.updateSelectionSum();
    },

    toggleSelectAll(headerCheckbox) {
        if (headerCheckbox.checked) {
            this.labels.forEach(label => {
                if (!label.deleted_at) this.selectedIds.add(label.id);
            });
        } else {
            this.selectedIds.clear();
        }
        this.renderLabels();
        this.updateSelectionSum();
    },

    updateSelectAllCheckbox() {
        const selectAll = document.getElementById('selectAllLabels');
        if (!selectAll || this.labels.length === 0) return;

        const activeLabels = this.labels.filter(l => !l.deleted_at);
        const allSelected = activeLabels.length > 0 && activeLabels.every(l => this.selectedIds.has(l.id));
        const someSelected = activeLabels.some(l => this.selectedIds.has(l.id));

        selectAll.checked = allSelected;
        selectAll.indeterminate = someSelected && !allSelected;
    },

    updateSelectionSum() {
        const panel = document.getElementById('selectionSumPanel');
        const countEl = document.getElementById('selectionCount');
        const totalEl = document.getElementById('selectionTotal');

        if (this.selectedIds.size === 0) {
            panel.classList.add('hidden');
            // Resetar o texto do total para evitar valor residual na memória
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

        countEl.textContent = count;
        totalEl.textContent = this.formatCurrency(total);
        panel.classList.remove('hidden');
    },

    clearSelection() {
        this.selectedIds.clear();
        this.renderLabels();
        this.updateSelectionSum();
        const selectAll = document.getElementById('selectAllLabels');
        if (selectAll) selectAll.checked = false;
    },

    // === Fim Lógica de Seleção ===

    applyFilters() {
        if (this.filterTimeout) {
            clearTimeout(this.filterTimeout);
        }
        this.filterTimeout = setTimeout(() => {
            this.loadLabels();
        }, 300);
    },

    // === Lógica de Exclusão ===

    deleteLabel(id) {
        if (app.user.role === 'master') {
            // Master: confirma e deleta direto
            if (!confirm('Tem certeza que deseja deletar esta etiqueta permanentemente?')) return;
            this.executeDelete(id, null);
        } else {
            // Editor: abre modal de justificativa
            this.deleteLabelId = id;
            this.deleteGroupId = null;
            document.getElementById('deleteReason').value = '';
            document.getElementById('deleteReasonError').classList.add('hidden');
            document.getElementById('deleteReasonModal').classList.add('active');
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
            document.getElementById('deleteReason').value = '';
            document.getElementById('deleteReasonError').classList.add('hidden');
            document.getElementById('deleteReasonModal').classList.add('active');
        }
    },

    closeDeleteModal() {
        document.getElementById('deleteReasonModal').classList.remove('active');
        this.deleteLabelId = null;
        this.deleteGroupId = null;
    },

    async confirmDelete() {
        const reason = document.getElementById('deleteReason').value.trim();
        if (!reason) {
            const errorEl = document.getElementById('deleteReasonError');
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
            const response = await app.apiRequest(`/api/labels/${id}/restore`, {
                method: 'POST'
            });

            if (response.ok) {
                this.loadLabels();
            } else {
                const data = await response.json();
                alert('Erro ao restaurar: ' + data.error);
            }
        } catch (error) {
            console.error('Erro ao restaurar etiqueta:', error);
        }
    },

    // === Fim Lógica de Exclusão ===

    async printLabel(id) {
        const label = this.labels.find(l => l.id === id);
        if (label) {
            try {
                const response = await app.apiRequest(`/api/labels/${id}/print`, {
                    method: 'POST'
                });
                if (response.ok) {
                    const data = await response.json();
                    label.print_count = data.print_count;
                    this.renderLabels();
                }
            } catch (error) {
                console.error('Erro ao registrar impressão:', error);
            }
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
        } catch (error) {
            console.error('Erro ao registrar impressão do lote:', error);
        }
        
        labelEditor.printLabel(activeItems);
    }
};
