// Componente de Etiqueta - Mostra TODAS as etiquetas (desmontagem + etiqueta)
const etiquetaModule = {
    labels: [],
    groupedLabels: [],
    monthSections: [],
    selectedIds: new Set(),
    expandedGroups: new Set(),
    expandedMonths: new Set(),
    _knownMonthsSignature: '',
    groupByMonth: true,
    sortColumn: 'generation_datetime',
    sortDirection: 'desc',
    _loadSeq: 0,
    filterTimeout: null,
    deleteLabelId: null,
    deleteGroupId: null,

    MONTH_NAMES: [
        'JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO',
        'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'
    ],

    getLabelValue(noteType) {
        const type = String(noteType || '').toLowerCase();
        if (type === '2') return 200;
        if (type === '5' || type === '10') return 300;
        if (type === 'bloco') return 250;
        if (type === 'moedas' || type === 'moeda') return 50;
        if (type === 'moedas_miudas' || type === 'moedas miudas') return 10;
        return 0;
    },

    formatCurrency(value) {
        return (Number(value) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    },

    getLabelTimestamp(label) {
        const raw = label.generation_datetime || label.created_at || '';
        if (!raw) return 0;
        const d = (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw))
            ? new Date(raw + 'T00:00:00')
            : new Date(raw);
        const t = d.getTime();
        return isNaN(t) ? 0 : t;
    },

    getLabelMonthKey(label) {
        const raw = label.generation_datetime || label.created_at || '';
        if (!raw) return 'sem-data';
        const d = (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw))
            ? new Date(raw + 'T00:00:00')
            : new Date(raw);
        if (!isNaN(d.getTime())) {
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        }
        const m = String(raw).match(/^(\d{4}-\d{2})/);
        return m ? m[1] : 'sem-data';
    },

    formatMonthKey(monthKey) {
        if (!monthKey || monthKey === 'sem-data') return 'SEM DATA DE GERAÇÃO';
        const [y, m] = monthKey.split('-');
        const idx = (parseInt(m, 10) || 1) - 1;
        return `${this.MONTH_NAMES[idx] || m} DE ${y}`;
    },

    async loadLabels() {
        const seq = ++this._loadSeq;
        const tbody = document.getElementById('etq-labelsTableBody');
        const isMaster = app.user && app.user.role === 'master';
        const visibleCols = isMaster ? 12 : 11;

        if (tbody && this.labels.length === 0) {
            tbody.innerHTML = `<tr><td colspan="${visibleCols}" class="text-center text-muted" style="padding: 1.5rem;">Carregando etiquetas...</td></tr>`;
        }

        try {
            const noteType = document.getElementById('etq-filterNoteType').value;
            const startDate = document.getElementById('etq-filterStartDate').value;
            const endDate = document.getElementById('etq-filterEndDate').value;
            const userId = document.getElementById('etq-filterUser') ? document.getElementById('etq-filterUser').value : '';
            const search = document.getElementById('etq-filterSearch').value;
            const showDeleted = document.getElementById('etq-filterDeleted') ? document.getElementById('etq-filterDeleted').value : 'false';
            const source = document.getElementById('etq-filterSource') ? document.getElementById('etq-filterSource').value : '';
            const status = document.getElementById('etq-filterStatus') ? document.getElementById('etq-filterStatus').value : '';

            const params = new URLSearchParams();
            params.append('view', 'etiqueta_gestao');

            if (noteType) params.append('note_type', noteType);
            if (startDate) params.append('start_date', startDate);
            if (endDate) params.append('end_date', endDate);
            if (userId) params.append('created_by', userId);
            if (search) params.append('search', search);
            if (showDeleted === 'true') params.append('show_deleted', 'true');
            if (source) params.append('source', source);
            if (status) params.append('status', status);

            const response = await app.apiRequest('/api/labels?' + params.toString());
            if (seq !== this._loadSeq) return;

            if (response.ok) {
                const payload = await response.json();
                this.labels = Array.isArray(payload) ? payload : [];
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
                console.error('Erro ao carregar etiquetas (módulo etiqueta)');
            }
        } catch (error) {
            if (seq !== this._loadSeq) return;
            console.error('Erro ao carregar etiquetas (módulo etiqueta):', error);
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

    // === Ordenação e Agrupamento por Mês ===

    setSort(column) {
        if (this.sortColumn === column) {
            this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
        } else {
            this.sortColumn = column;
            const ascByDefault = ['event_name', 'created_by_username', 'status', 'source'];
            this.sortDirection = ascByDefault.includes(column) ? 'asc' : 'desc';
        }
        const sortSel = document.getElementById('etq-sortColumn');
        if (sortSel) sortSel.value = this.sortColumn;
        this.buildGroups();
        this.renderLabels();
    },

    onSortControlChange() {
        const sortSel = document.getElementById('etq-sortColumn');
        if (sortSel && sortSel.value) {
            this.sortColumn = sortSel.value;
        }
        this.buildGroups();
        this.renderLabels();
    },

    toggleSortDirection() {
        this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
        this.buildGroups();
        this.renderLabels();
    },

    toggleGroupByMonth() {
        this.groupByMonth = !this.groupByMonth;
        this.buildGroups();
        this.renderLabels();
    },

    toggleMonthExpand(monthKey) {
        if (this.expandedMonths.has(monthKey)) {
            this.expandedMonths.delete(monthKey);
        } else {
            this.expandedMonths.add(monthKey);
        }
        this.renderLabels();
    },

    toggleExpandAllMonths() {
        const allKeys = (this.monthSections || []).map(s => s.monthKey);
        if (allKeys.length === 0) return;
        const allExpanded = allKeys.every(k => this.expandedMonths.has(k));
        if (allExpanded) {
            this.expandedMonths.clear();
        } else {
            allKeys.forEach(k => this.expandedMonths.add(k));
        }
        this.renderLabels();
    },

    toggleMonthCheckbox(monthKey, checkbox) {
        const section = (this.monthSections || []).find(s => s.monthKey === monthKey);
        if (!section) return;
        const activeItems = section.items.filter(l => !l.deleted_at);
        if (checkbox.checked) {
            activeItems.forEach(l => this.selectedIds.add(l.id));
        } else {
            activeItems.forEach(l => this.selectedIds.delete(l.id));
        }
        this.renderLabels();
        this.updateSelectionSum();
    },

    _compareLabels(a, b) {
        const dir = this.sortDirection === 'asc' ? 1 : -1;
        let cmp = 0;

        switch (this.sortColumn) {
            case 'id':
                cmp = (Number(a.id) || 0) - (Number(b.id) || 0);
                break;
            case 'event_name':
                cmp = String(a.event_name || '').localeCompare(String(b.event_name || ''), 'pt-BR', { sensitivity: 'base' });
                break;
            case 'note_type': {
                const va = this.getLabelValue(a.note_type);
                const vb = this.getLabelValue(b.note_type);
                cmp = va !== vb ? (va - vb) : String(a.note_type || '').localeCompare(String(b.note_type || ''), 'pt-BR', { numeric: true });
                break;
            }
            case 'value':
                cmp = this.getLabelValue(a.note_type) - this.getLabelValue(b.note_type);
                break;
            case 'code':
                cmp = String(a.code || '').localeCompare(String(b.code || ''), 'pt-BR', { numeric: true });
                break;
            case 'created_by_username':
                cmp = String(a.created_by_username || '').localeCompare(String(b.created_by_username || ''), 'pt-BR', { sensitivity: 'base' });
                break;
            case 'source':
                cmp = String(a.source || 'desmontagem').localeCompare(String(b.source || 'desmontagem'), 'pt-BR', { sensitivity: 'base' });
                break;
            case 'print_count':
                cmp = (Number(a.print_count) || 0) - (Number(b.print_count) || 0);
                break;
            case 'status': {
                const sa = a.deleted_at ? 'removida' : (a.status || 'aguardando');
                const sb = b.deleted_at ? 'removida' : (b.status || 'aguardando');
                cmp = String(sa).localeCompare(String(sb), 'pt-BR', { sensitivity: 'base' });
                break;
            }
            case 'generation_datetime':
            default:
                cmp = this.getLabelTimestamp(a) - this.getLabelTimestamp(b);
                break;
        }

        if (cmp !== 0) return cmp * dir;
        return ((Number(b.id) || 0) - (Number(a.id) || 0));
    },

    _compareGroups(ga, gb) {
        const dir = this.sortDirection === 'asc' ? 1 : -1;
        let cmp = 0;

        if (this.sortColumn === 'value') {
            const va = ga.items.reduce((s, l) => s + this.getLabelValue(l.note_type), 0);
            const vb = gb.items.reduce((s, l) => s + this.getLabelValue(l.note_type), 0);
            cmp = va - vb;
        } else if (this.sortColumn === 'print_count') {
            const pa = ga.items.reduce((s, l) => s + (Number(l.print_count) || 0), 0);
            const pb = gb.items.reduce((s, l) => s + (Number(l.print_count) || 0), 0);
            cmp = pa - pb;
        } else if (this.sortColumn === 'id') {
            const ia = this.sortDirection === 'asc'
                ? Math.min(...ga.items.map(l => Number(l.id) || 0))
                : Math.max(...ga.items.map(l => Number(l.id) || 0));
            const ib = this.sortDirection === 'asc'
                ? Math.min(...gb.items.map(l => Number(l.id) || 0))
                : Math.max(...gb.items.map(l => Number(l.id) || 0));
            cmp = ia - ib;
        } else if (this.sortColumn === 'generation_datetime') {
            const ta = this.sortDirection === 'asc'
                ? Math.min(...ga.items.map(l => this.getLabelTimestamp(l)))
                : Math.max(...ga.items.map(l => this.getLabelTimestamp(l)));
            const tb = this.sortDirection === 'asc'
                ? Math.min(...gb.items.map(l => this.getLabelTimestamp(l)))
                : Math.max(...gb.items.map(l => this.getLabelTimestamp(l)));
            cmp = ta - tb;
        } else {
            return this._compareLabels(ga.base, gb.base);
        }

        if (cmp !== 0) return cmp * dir;
        return this._compareLabels(ga.base, gb.base);
    },

    _buildBatchGroupsFromList(labelSubset) {
        // Primeiro ordenar por geração DESC para formar lotes contíguos consistentes e ordenar itens internos depois
        const chronoSorted = [...labelSubset].sort((a, b) => {
            const diff = this.getLabelTimestamp(b) - this.getLabelTimestamp(a);
            return diff !== 0 ? diff : ((Number(b.id) || 0) - (Number(a.id) || 0));
        });

        const groups = [];
        const eventGroups = {};

        chronoSorted.forEach((label) => {
            if (label.event_name) {
                const groupKey = (label.event_id || label.event_name) + '_' + (label.note_type || '');
                if (eventGroups[groupKey] !== undefined) {
                    groups[eventGroups[groupKey]].items.push(label);
                } else {
                    eventGroups[groupKey] = groups.length;
                    groups.push({
                        id: label.id,
                        base: label,
                        items: [label]
                    });
                }
            } else {
                const lastGroup = groups[groups.length - 1];
                if (lastGroup &&
                    !lastGroup.base.event_name &&
                    lastGroup.base.generation_datetime === label.generation_datetime &&
                    lastGroup.base.note_type === label.note_type &&
                    lastGroup.base.created_by_username === label.created_by_username) {
                    lastGroup.items.push(label);
                } else {
                    groups.push({
                        id: label.id,
                        base: label,
                        items: [label]
                    });
                }
            }
        });

        // Ordenar itens dentro de cada lote e ordenar os lotes conforme o ordenador ativo
        groups.forEach(g => {
            g.items.sort((a, b) => this._compareLabels(a, b));
            g.base = g.items[0] || g.base;
        });
        groups.sort((ga, gb) => this._compareGroups(ga, gb));

        return groups;
    },

    buildGroups() {
        this.groupedLabels = [];
        this.monthSections = [];

        if (!Array.isArray(this.labels) || this.labels.length === 0) {
            this._knownMonthsSignature = '';
            return;
        }

        if (!this.groupByMonth) {
            this.groupedLabels = this._buildBatchGroupsFromList(this.labels);
            return;
        }

        // Agrupar primeiro por mês de geração (YYYY-MM)
        const buckets = new Map();
        this.labels.forEach(label => {
            const mKey = this.getLabelMonthKey(label);
            if (!buckets.has(mKey)) buckets.set(mKey, []);
            buckets.get(mKey).push(label);
        });

        const monthKeys = Array.from(buckets.keys());
        const monthDirAsc = (this.sortColumn === 'generation_datetime' || this.sortColumn === 'id') && this.sortDirection === 'asc';
        monthKeys.sort((a, b) => {
            if (a === 'sem-data') return 1;
            if (b === 'sem-data') return -1;
            return monthDirAsc ? a.localeCompare(b) : b.localeCompare(a);
        });

        // Se o conjunto de meses carregados mudou, expandir o 1º mês (mais relevante) automaticamente
        const signature = [...monthKeys].sort().join('|');
        if (signature !== this._knownMonthsSignature) {
            this._knownMonthsSignature = signature;
            this.expandedMonths.clear();
            if (monthKeys.length > 0) {
                this.expandedMonths.add(monthKeys[0]);
            }
        }

        monthKeys.forEach(mKey => {
            const items = buckets.get(mKey) || [];
            const groups = this._buildBatchGroupsFromList(items);
            this.groupedLabels.push(...groups);

            let totalValue = 0;
            let aguardando = 0;
            let reuso = 0;
            let montada = 0;
            let consumida = 0;
            let removida = 0;

            items.forEach(l => {
                if (l.deleted_at) {
                    removida++;
                    return;
                }
                totalValue += this.getLabelValue(l.note_type);
                const st = l.status || 'aguardando';
                if (st === 'aguardando') aguardando++;
                else if (st === 'em reutilizacao') reuso++;
                else if (st === 'montada') montada++;
                else if (st === 'consumida') consumida++;
            });

            this.monthSections.push({
                monthKey: mKey,
                monthLabel: this.formatMonthKey(mKey),
                items,
                groups,
                totalValue,
                counts: { aguardando, reuso, montada, consumida, removida }
            });
        });
    },

    renderMonthHeaderRow(section, isExpanded, visibleCols) {
        const activeItems = section.items.filter(l => !l.deleted_at);
        const allSelected = activeItems.length > 0 && activeItems.every(l => this.selectedIds.has(l.id));
        const chevron = isExpanded ? '▼' : '▶';
        const c = section.counts;

        const statusPills = [];
        if (c.aguardando > 0) statusPills.push(`<span style="background: rgba(149,165,166,0.2); color: var(--text-secondary); padding: 0.15rem 0.5rem; border-radius: 999px; font-size: 0.74rem; font-weight: 600;">Aguardando: ${c.aguardando}</span>`);
        if (c.reuso > 0) statusPills.push(`<span style="background: rgba(245,158,11,0.18); color: var(--warning-color); padding: 0.15rem 0.5rem; border-radius: 999px; font-size: 0.74rem; font-weight: 600;">Reuso: ${c.reuso}</span>`);
        if (c.montada > 0) statusPills.push(`<span style="background: rgba(59,130,246,0.18); color: #60a5fa; padding: 0.15rem 0.5rem; border-radius: 999px; font-size: 0.74rem; font-weight: 600;">Montadas: ${c.montada}</span>`);
        if (c.consumida > 0) statusPills.push(`<span style="background: rgba(239,68,68,0.18); color: var(--error-color); padding: 0.15rem 0.5rem; border-radius: 999px; font-size: 0.74rem; font-weight: 600;">Consumidas: ${c.consumida}</span>`);
        if (c.removida > 0) statusPills.push(`<span style="background: rgba(239,68,68,0.25); color: var(--error-color); padding: 0.15rem 0.5rem; border-radius: 999px; font-size: 0.74rem; font-weight: 600;">Removidas: ${c.removida}</span>`);

        return `
      <tr class="etq-month-header-row" data-month-key="${section.monthKey}" style="background: rgba(99, 102, 241, 0.12); border-top: 2px solid var(--border-color); border-bottom: 1px solid var(--border-color); cursor: pointer; user-select: none;">
        <td style="text-align: center;" onclick="event.stopPropagation();">
          <input type="checkbox"
                 class="etq-month-checkbox"
                 data-month-key="${section.monthKey}"
                 ${allSelected ? 'checked' : ''}
                 ${activeItems.length === 0 ? 'disabled' : ''}
                 onchange="etiquetaModule.toggleMonthCheckbox('${section.monthKey}', this)"
                 title="Selecionar todas as etiquetas de ${section.monthLabel}">
        </td>
        <td colspan="${visibleCols - 1}" onclick="etiquetaModule.toggleMonthExpand('${section.monthKey}')" style="padding: 0.65rem 0.85rem;">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.6rem;">
            <div style="display: flex; align-items: center; gap: 0.65rem; flex-wrap: wrap;">
              <span style="font-weight: 800; font-size: 0.92rem; color: var(--primary-light);">${chevron} 📅 ${section.monthLabel}</span>
              <span style="font-size: 0.82rem; font-weight: 700; background: var(--bg-tertiary); color: var(--text-primary); padding: 0.18rem 0.6rem; border-radius: 6px; border: 1px solid var(--border-color);">${section.items.length} etiqueta(s)</span>
              <span style="font-size: 0.85rem; font-weight: 700; color: var(--success-color);">Total Gerado: ${this.formatCurrency(section.totalValue)}</span>
            </div>
            <div style="display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap;">
              ${statusPills.join('')}
              <span style="font-size: 0.75rem; color: var(--text-muted); margin-left: 0.25rem;">${isExpanded ? 'Recolher ▲' : 'Expandir ▼'}</span>
            </div>
          </div>
        </td>
      </tr>
        `;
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
      <tr style="font-size: 0.85rem; background-color: var(--bg-tertiary); border-left: 4px solid var(--primary);">
        <td style="text-align: center;">
          <input type="checkbox"
                 ${allSelected ? 'checked' : ''}
                 ${allDeleted ? 'disabled' : ''}
                 onchange="etiquetaModule.toggleGroupCheckbox(${group.id}, this)"
                 title="Selecionar lote">
        </td>
        <td style="white-space: nowrap; cursor: pointer;" onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})"><strong>Lote #${minId}-${maxId}</strong></td>
        <td style="cursor: pointer;" onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})">${base.event_name ? app.escapeHtml(base.event_name) : '-'}</td>
        <td style="cursor: pointer;" onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})"><strong>${base.note_type}</strong></td>
        <td style="white-space: nowrap; cursor: pointer;" onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})"><strong>${this.formatCurrency(totalValue)}</strong> <small>(${count}x)</small></td>
        <td style="cursor: pointer;" onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})"><span class="badge" style="background:#555;">${count} códigos</span></td>
        <td style="text-align: center; line-height: 1.2; cursor: pointer;" onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})">${utils.formatDateTime(base.generation_datetime).replace(' ', '<br>')}</td>
        <td style="display: none;" onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})">${base.time_matches ? '✓ Sim' : '✗ Não'}</td>
        <td style="display: none;" onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})">${base.room_time ? utils.formatDateTime(base.room_time) : '-'}</td>
        <td style="cursor: pointer;" onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})">${base.created_by_username || '-'}</td>
        <td style="cursor: pointer;" onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})"><span class="badge" style="background: ${(base.source || 'desmontagem') === 'etiqueta' ? '#e67e22' : '#3498db'}; font-size: 0.7rem;">${(base.source || 'desmontagem') === 'etiqueta' ? 'Etiq.' : 'Desm.'}</span></td>
        ${isMaster ? `<td style="text-align: center; font-weight: 600; cursor: pointer;" onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})">${totalPrints}</td>` : ''}
        <td style="cursor: pointer;" onclick="etiquetaModule.toggleGroupExpand(event, ${group.id})">${statusHtml}</td>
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
          ${(isMaster || base.created_by === app.user.id || (base.status === 'consumida' || (group.items && group.items.some(x => x.status === 'consumida')))) ? `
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
           style="font-size: 0.85rem; ${isSubRow ? 'background-color: var(--bg-secondary);' : ''}">
        <td style="text-align: center;">
          <input type="checkbox"
                 ${isSelected ? 'checked' : ''}
                 ${isDeleted ? 'disabled' : ''}
                 onchange="etiquetaModule.toggleSelect(${label.id}, this)"
                 title="Selecionar etiqueta #${label.id}">
        </td>
        <td style="white-space: nowrap;">${indentStr}#${label.id}</td>
        <td>${label.event_name ? app.escapeHtml(label.event_name) : '-'}</td>
        <td><strong>${label.note_type}</strong></td>
        <td style="white-space: nowrap;">${this.formatCurrency(value)}</td>
        <td><small>${label.code || '-'}</small></td>
        <td style="text-align: center; line-height: 1.2;">${utils.formatDateTime(label.generation_datetime).replace(' ', '<br>')}</td>
        <td style="display: none;">${label.time_matches ? '✓ Sim' : '✗ Não'}</td>
        <td style="display: none;">${label.room_time ? utils.formatDateTime(label.room_time) : '-'}</td>
        <td>${label.created_by_username || '-'}</td>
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

    _syncToolbarControls() {
        // Atualizar seletor e botão de direção da ordenação
        const sortSel = document.getElementById('etq-sortColumn');
        if (sortSel && sortSel.value !== this.sortColumn) {
            sortSel.value = this.sortColumn;
        }
        const dirBtn = document.getElementById('etq-sortDirectionBtn');
        if (dirBtn) {
            dirBtn.innerHTML = this.sortDirection === 'asc'
                ? '⬆ Crescente'
                : '⬇ Decrescente';
            dirBtn.title = this.sortDirection === 'asc'
                ? 'Ordem crescente ativa — clique para inverter para decrescente'
                : 'Ordem decrescente ativa — clique para inverter para crescente';
        }

        // Atualizar botão Agrupar por Mês
        const grpBtn = document.getElementById('etq-groupMonthBtn');
        if (grpBtn) {
            grpBtn.style.borderColor = this.groupByMonth ? 'var(--primary)' : 'var(--border-color)';
            grpBtn.style.background = this.groupByMonth ? 'rgba(99, 102, 241, 0.2)' : 'var(--bg-tertiary)';
            grpBtn.style.color = this.groupByMonth ? 'var(--primary-light)' : 'var(--text-secondary)';
            grpBtn.innerHTML = this.groupByMonth ? '📅 Agrupado por Mês ✓' : '📅 Agrupar por Mês';
        }

        // Atualizar botão Expandir/Recolher Meses
        const expBtn = document.getElementById('etq-expandMonthsBtn');
        if (expBtn) {
            if (!this.groupByMonth || this.monthSections.length <= 1) {
                expBtn.style.display = 'none';
            } else {
                expBtn.style.display = 'inline-flex';
                const allExpanded = this.monthSections.every(s => this.expandedMonths.has(s.monthKey));
                expBtn.innerHTML = allExpanded ? '📁 Recolher Meses' : '📂 Expandir Meses';
            }
        }

        // Contador resumo no topo da tabela
        const summaryInfo = document.getElementById('etq-totalSummaryBadge');
        if (summaryInfo) {
            const activeLabels = (this.labels || []).filter(l => !l.deleted_at);
            const totalSum = activeLabels.reduce((acc, l) => acc + this.getLabelValue(l.note_type), 0);
            summaryInfo.innerHTML = `<strong>${this.labels.length}</strong> etiqueta(s) • Total ativo: <strong style="color: var(--success-color);">${this.formatCurrency(totalSum)}</strong>`;
        }

        // Ícones de ordenação nas colunas do cabeçalho
        const sortableCols = ['id', 'event_name', 'note_type', 'value', 'code', 'generation_datetime', 'created_by_username', 'source', 'print_count', 'status'];
        sortableCols.forEach(col => {
            const iconEl = document.getElementById(`etqSortIcon_${col}`);
            if (iconEl) {
                iconEl.textContent = (this.sortColumn === col) ? (this.sortDirection === 'asc' ? '▲' : '▼') : '';
            }
        });
    },

    _renderGroupsHtml(groups, isMaster, showDeleted) {
        let html = '';
        groups.forEach((group) => {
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
        return html;
    },

    renderLabels() {
        const tbody = document.getElementById('etq-labelsTableBody');
        if (!tbody) return;

        const isMaster = app.user && app.user.role === 'master';
        const showDeleted = document.getElementById('etq-filterDeleted') ? document.getElementById('etq-filterDeleted').value === 'true' : false;

        const printCountHeader = document.getElementById('etq-printCountHeader');
        if (printCountHeader) printCountHeader.style.display = isMaster ? '' : 'none';

        // Sincronizar opção "Impressões" no select de ordenação conforme perfil
        const sortPrintOpt = document.getElementById('etq-sortOptPrintCount');
        if (sortPrintOpt) sortPrintOpt.style.display = isMaster ? '' : 'none';

        this._syncToolbarControls();

        const visibleCols = isMaster ? 12 : 11;
        if (this.labels.length === 0) {
            tbody.innerHTML = `<tr><td colspan="${visibleCols}" class="text-center text-muted" style="padding: 1.5rem;">Nenhuma etiqueta encontrada para o período/filtros selecionados.</td></tr>`;
            this.updateSelectAllCheckbox();
            return;
        }

        let html = '';

        if (this.groupByMonth) {
            this.monthSections.forEach(section => {
                const isExpanded = this.expandedMonths.has(section.monthKey);
                html += this.renderMonthHeaderRow(section, isExpanded, visibleCols);
                if (isExpanded) {
                    html += this._renderGroupsHtml(section.groups, isMaster, showDeleted);
                }
            });
        } else {
            html = this._renderGroupsHtml(this.groupedLabels, isMaster, showDeleted);
        }

        tbody.innerHTML = html;

        // Atualizar estado indeterminate dos checkboxes mensais
        if (this.groupByMonth) {
            tbody.querySelectorAll('.etq-month-checkbox').forEach(cb => {
                const mKey = cb.getAttribute('data-month-key');
                const sec = this.monthSections.find(s => s.monthKey === mKey);
                if (!sec) return;
                const active = sec.items.filter(l => !l.deleted_at);
                const allSel = active.length > 0 && active.every(l => this.selectedIds.has(l.id));
                const someSel = active.some(l => this.selectedIds.has(l.id));
                cb.indeterminate = someSel && !allSel;
            });
        }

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
        if (!selectAll) return;
        if (this.labels.length === 0) {
            selectAll.checked = false;
            selectAll.indeterminate = false;
            return;
        }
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

    applyPresetFilter() {
        const preset = document.getElementById('etq-filterPreset');
        if (!preset) return;
        const value = preset.value;
        const startEl = document.getElementById('etq-filterStartDate');
        const endEl = document.getElementById('etq-filterEndDate');
        const now = new Date();

        const formatLocalDate = (d) => {
            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            return `${y}-${m}-${day}`;
        };

        if (value === 'hoje') {
            const todayStr = formatLocalDate(now);
            startEl.value = todayStr;
            endEl.value = todayStr;
        } else if (value === 'semana_atual') {
            const day = now.getDay();
            const diffToMonday = (day === 0) ? -6 : 1 - day;
            const monday = new Date(now);
            monday.setDate(now.getDate() + diffToMonday);
            const sunday = new Date(monday);
            sunday.setDate(monday.getDate() + 6);
            startEl.value = formatLocalDate(monday);
            endEl.value = formatLocalDate(sunday);
        } else if (value === 'semana_passada') {
            const day = now.getDay();
            const diffToMonday = (day === 0) ? -6 : 1 - day;
            const thisMonday = new Date(now);
            thisMonday.setDate(now.getDate() + diffToMonday);
            const lastMonday = new Date(thisMonday);
            lastMonday.setDate(thisMonday.getDate() - 7);
            const lastSunday = new Date(lastMonday);
            lastSunday.setDate(lastMonday.getDate() + 6);
            startEl.value = formatLocalDate(lastMonday);
            endEl.value = formatLocalDate(lastSunday);
        } else if (value === 'mes') {
            const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
            const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
            startEl.value = formatLocalDate(firstDay);
            endEl.value = formatLocalDate(lastDay);
        } else if (value === 'mes_passado') {
            const firstDay = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            const lastDay = new Date(now.getFullYear(), now.getMonth(), 0);
            startEl.value = formatLocalDate(firstDay);
            endEl.value = formatLocalDate(lastDay);
        } else if (value === 'ultimos_3_meses') {
            const firstDay = new Date(now.getFullYear(), now.getMonth() - 2, 1);
            const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
            startEl.value = formatLocalDate(firstDay);
            endEl.value = formatLocalDate(lastDay);
        } else if (value === 'ano') {
            startEl.value = `${now.getFullYear()}-01-01`;
            endEl.value = `${now.getFullYear()}-12-31`;
        } else if (value === 'todos') {
            startEl.value = '';
            endEl.value = '';
        }

        if (value !== 'custom') {
            this.applyFilters();
        }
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
                    .then(data => { if (data) { label.print_count = data.print_count; } })
            ));
            this.renderLabels();
        } catch (error) { console.error('Erro ao registrar impressão do lote:', error); }
        labelEditor.printLabel(activeItems);
    },

    // === Histórico ===
    async viewHistory(id) {
        try {
            const response = await app.apiRequest(`/api/labels/${id}/history`);
            if (response.ok) {
                const data = await response.json();
                const logs = Array.isArray(data) ? data : data.logs;
                const currentCode = data.currentCode;

                const tbody = document.getElementById('labelHistoryTableBody');
                document.getElementById('labelHistoryModalTitle').textContent = `Histórico de Transações #${id}`;

                if (currentCode) {
                    const thead = tbody.previousElementSibling;
                    if (thead && !document.getElementById('currentActiveCodeRow')) {
                        const tr = document.createElement('tr');
                        tr.id = 'currentActiveCodeRow';
                        tr.style.background = 'rgba(46,204,113,0.15)';
                        tr.innerHTML = `<td colspan="3" style="text-align: center; padding: 0.8rem; border-bottom: 2px solid var(--border-color);">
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
                    tbody.innerHTML = '<tr><td colspan="3" class="text-center">Nenhum histórico encontrado</td></tr>';
                } else {
                    tbody.innerHTML = logs.map((entry, idx) => {
                        let desc = String(entry.action || entry.code || '');
                        let acaoHtml = app.escapeHtml(desc);
                        const lowerDesc = desc.toLowerCase();

                        if (lowerDesc.includes('montada em')) {
                            acaoHtml = `<span style="color: var(--primary); font-weight: bold;">📦 ${app.escapeHtml(desc)}</span>`;
                        } else if (lowerDesc.includes('desmontagem') || lowerDesc.includes('desmontada')) {
                            acaoHtml = `<span style="color: #3498db; font-weight: bold;">🔨 ${app.escapeHtml(desc)}</span>`;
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
