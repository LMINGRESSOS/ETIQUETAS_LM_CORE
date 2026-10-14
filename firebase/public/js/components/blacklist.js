const blacklist = {
    _stats: [],

    init() {
        if (!app.token) return; // showApp() carrega os gerentes após o login
        this.loadManagers();
    },

    async load() {
        const tbody = document.getElementById('blacklistTableBody');
        if (tbody) tbody.innerHTML = '<tr><td colspan="7" style="padding: 2rem; text-align: center;">Carregando...</td></tr>';
        try {
            const response = await app.apiRequest('/api/blacklist/stats');
            if (!response.ok) {
                const errText = await response.text();
                if (tbody) tbody.innerHTML = `<tr><td colspan="7" style="padding: 2rem; text-align: center; color: var(--error-color);">Erro ${response.status}: ${errText}</td></tr>`;
                return;
            }
            this._stats = await response.json();
            this.filterTable();
        } catch (error) {
            console.error('Erro ao carregar black list:', error);
            if (tbody) tbody.innerHTML = `<tr><td colspan="7" style="padding: 2rem; text-align: center; color: var(--error-color);">Erro: ${error.message}</td></tr>`;
        }
    },

    filterTable() {
        const query = (document.getElementById('blacklistSearch') || {}).value || '';
        const q = query.trim().toLowerCase();
        if (!q) { this.renderTable(this._stats); return; }
        const filtered = this._stats.filter(s => {
            if ((s.manager_name || '').toLowerCase().includes(q)) return true;
            if (s.events && s.events.some(e => (e.event_name || '').toLowerCase().includes(q))) return true;
            return false;
        });
        this.renderTable(filtered, q);
    },

    renderTable(stats, searchQuery) {
        const tbody = document.getElementById('blacklistTableBody');
        if (!tbody) return;

        if (!stats || stats.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted" style="padding: 2rem;">Nenhum resultado encontrado.</td></tr>';
            return;
        }

        tbody.innerHTML = stats.map((s, idx) => {
            const hasBreakages = s.breakages_count > 0;
            const hasTrocos = (s.linked_trocos || 0) > 0;
            const rowStyle = (hasBreakages || hasTrocos) ? '' : 'opacity: 0.5;';
            const replacementText = s.replacement_count > 0 
                ? `${s.replacement_count}x (R$ ${(s.total_replacement_value || 0).toFixed(2)})` 
                : '-';
            const hasEvents = s.events && s.events.length > 0;
            const expandIcon = hasEvents ? '<i class="fas fa-chevron-right" style="font-size: 0.7rem; margin-right: 6px; transition: transform 0.2s;"></i>' : '<span style="width: 18px; display: inline-block;"></span>';
            
            // Auto-expand if search matched an event name
            const shouldExpand = searchQuery && hasEvents && s.events.some(e => (e.event_name || '').toLowerCase().includes(searchQuery));

            let html = `
                <tr class="bl-row" data-idx="${idx}" style="${rowStyle} ${hasEvents ? 'cursor: pointer;' : ''}" ${hasEvents ? `onclick="blacklist.toggleRow(${idx})"` : ''}>
                    <td style="font-weight: 600;">${expandIcon}${app.escapeHtml(s.manager_name)}</td>
                    <td style="text-align: center; font-weight: 600; color: ${hasTrocos ? 'var(--primary-color)' : 'var(--text-muted)'};">${hasTrocos ? s.linked_trocos : '-'}</td>
                    <td style="text-align: center;">${hasBreakages ? s.breakages_count : '-'}</td>
                    <td style="text-align: right; color: ${s.total_breakage_value > 0 ? 'var(--error-color)' : 'var(--text-muted)'}; font-weight: ${s.total_breakage_value > 0 ? '600' : '400'};">
                        ${s.total_breakage_value > 0 ? 'R$ ' + s.total_breakage_value.toFixed(2) : '-'}
                    </td>
                    <td style="text-align: center; color: ${(s.tolerated_breakages_count || 0) > 0 ? 'var(--warning-color)' : 'var(--text-muted)'};">${(s.tolerated_breakages_count || 0) > 0 ? s.tolerated_breakages_count : '-'}</td>
                    <td style="text-align: right; color: ${(s.total_tolerated_value || 0) > 0 ? 'var(--warning-color)' : 'var(--text-muted)'};">${(s.total_tolerated_value || 0) > 0 ? 'R$ ' + s.total_tolerated_value.toFixed(2) : '-'}</td>
                    <td style="text-align: right;">${replacementText}</td>
                </tr>
            `;

            if (hasEvents) {
                html += `<tr class="bl-detail" data-idx="${idx}" style="display: ${shouldExpand ? 'table-row' : 'none'};">
                    <td colspan="7" style="padding: 0; border-top: none;">
                        <div style="background: var(--bg-secondary, #1a1a1a); padding: 0.5rem 1rem; border-left: 3px solid var(--primary-color);">
                            <table style="width: 100%; font-size: 0.85rem;">
                                <thead>
                                    <tr style="color: var(--text-secondary); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.5px;">
                                        <th style="padding: 4px 8px; text-align: left;">Evento</th>
                                        <th style="padding: 4px 8px; text-align: right;">Enviado</th>
                                        <th style="padding: 4px 8px; text-align: right;">Desmontado</th>
                                        <th style="padding: 4px 8px; text-align: right;">Quebra</th>
                                        <th style="padding: 4px 8px; text-align: center;">Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${s.events.map(e => {
                                        const isMatch = searchQuery && (e.event_name || '').toLowerCase().includes(searchQuery);
                                        return `<tr style="${isMatch ? 'background: rgba(var(--primary-rgb, 99,102,241), 0.1);' : ''}">
                                            <td style="padding: 4px 8px;">${app.escapeHtml(e.event_name)}</td>
                                            <td style="padding: 4px 8px; text-align: right;">R$ ${(e.total_enviado || 0).toFixed(2)}</td>
                                            <td style="padding: 4px 8px; text-align: right;">R$ ${(e.total_desmontado || 0).toFixed(2)}</td>
                                            <td style="padding: 4px 8px; text-align: right; color: ${e.breakage_value > 0 ? 'var(--error-color)' : (e.difference_value > 0 ? 'var(--success-color)' : 'var(--text-muted)')}; font-weight: ${(e.breakage_value > 0 || e.difference_value > 0) ? '600' : '400'};">
                                                ${e.breakage_value > 0 ? 'R$ ' + e.breakage_value.toFixed(2) : (e.difference_value > 0 ? '+R$ ' + e.difference_value.toFixed(2) : '-')}
                                            </td>
                                            <td style="padding: 4px 8px; text-align: center; font-size: 0.8rem;">
                                                ${e.breakage_value > 0 ? (e.within_tolerance ? '<span style="color: var(--success-color);">Tolerada</span>' : '<span style="color: var(--error-color);">Excedeu</span>') : (e.difference_value > 0 ? '<span style="color: var(--primary-color);">Sobra</span>' : '-')}
                                            </td>
                                        </tr>`;
                                    }).join('')}
                                </tbody>
                            </table>
                        </div>
                    </td>
                </tr>`;
            }
            return html;
        }).join('');

        // Auto-expand searched rows
        if (searchQuery) {
            document.querySelectorAll('.bl-detail[style*="table-row"]').forEach(row => {
                const idx = row.dataset.idx;
                const icon = document.querySelector(`.bl-row[data-idx="${idx}"] .fa-chevron-right`);
                if (icon) icon.style.transform = 'rotate(90deg)';
            });
        }
    },

    toggleRow(idx) {
        const detail = document.querySelector(`.bl-detail[data-idx="${idx}"]`);
        const icon = document.querySelector(`.bl-row[data-idx="${idx}"] .fa-chevron-right`);
        if (!detail) return;
        const isVisible = detail.style.display !== 'none';
        detail.style.display = isVisible ? 'none' : 'table-row';
        if (icon) icon.style.transform = isVisible ? '' : 'rotate(90deg)';
    },

    // === Gestão de Gerentes ===
    openManagerModal() {
        const modal = document.getElementById('managerModal');
        modal.style.display = 'flex';
        this.loadManagersList();
        // Enter para salvar
        const input = document.getElementById('newManagerName');
        input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); this.saveManager(); } };
        setTimeout(() => input.focus(), 100);
    },

    closeManagerModal() {
        const modal = document.getElementById('managerModal');
        modal.style.display = 'none';
        document.getElementById('newManagerName').value = '';
    },

    async loadManagersList() {
        const listEl = document.getElementById('activeManagersList');
        if (!listEl) return;
        listEl.innerHTML = '<li style="padding: 0.5rem 0;">Carregando...</li>';
        
        try {
            const res = await app.apiRequest('/api/blacklist/managers');
            const managers = await res.json();
            if (!managers || managers.length === 0) {
                listEl.innerHTML = '<li style="padding: 0.5rem 0; color: var(--text-secondary);">Nenhum gerente cadastrado.</li>';
                return;
            }
            listEl.innerHTML = managers.map(m => `
                <li id="mgr-row-${m.id}" style="display: flex; justify-content: space-between; align-items: center; padding: 0.5rem; border-bottom: 1px solid var(--border-color);">
                    <span id="mgr-name-${m.id}" style="flex: 1; cursor: pointer;" ondblclick="blacklist.editManager('${m.id}', '${app.escapeHtml(m.name).replace(/'/g, "\\'")}')" title="Duplo clique para editar">${app.escapeHtml(m.name)}</span>
                    <div style="display: flex; gap: 4px;">
                        <button class="btn btn-icon" style="color: var(--primary-color); font-size: 0.8rem;" onclick="blacklist.editManager('${m.id}', '${app.escapeHtml(m.name).replace(/'/g, "\\'")}')" title="Editar nome">
                            <i class="fas fa-pen"></i>
                        </button>
                        <button class="btn btn-icon" style="color: var(--error-color);" onclick="blacklist.deleteManager('${m.id}')" title="Remover">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </li>
            `).join('');
        } catch(e) {
            listEl.innerHTML = '<li style="padding: 0.5rem 0; color: var(--error-color);">Erro ao carregar gerentes.</li>';
        }
    },

    async saveManager(force = false) {
        const nameInput = document.getElementById('newManagerName');
        const name = nameInput.value.trim();
        if (!name) {
            alert('Digite o nome do gerente.');
            return;
        }

        const btn = document.querySelector('#managerModal .btn-primary');
        const originalText = btn.innerHTML;
        try {
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

            const response = await app.apiRequest('/api/blacklist/managers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, force })
            });

            if (!response.ok) {
                const errData = await response.json();
                if (errData.error === 'similar') {
                    btn.disabled = false;
                    btn.innerHTML = originalText;
                    if (confirm(errData.message)) {
                        return this.saveManager(true);
                    }
                    return;
                }
                throw new Error(errData.error || 'Erro ao salvar');
            }

            nameInput.value = '';
            this.loadManagersList();
            this.loadManagers();
            
            btn.disabled = false;
            btn.innerHTML = originalText;
        } catch(e) {
            btn.disabled = false;
            btn.innerHTML = originalText;
            alert('Erro ao salvar gerente: ' + e.message);
        }
    },

    async deleteManager(id) {
        if (!confirm('Deseja realmente remover este gerente da lista?')) return;
        try {
            await app.apiRequest('/api/blacklist/managers/' + id, { method: 'DELETE' });
            this.loadManagersList();
            this.loadManagers(); // update dropdown
        } catch(e) {
            alert('Erro ao remover gerente.');
        }
    },

    editManager(id, currentName) {
        const nameSpan = document.getElementById('mgr-name-' + id);
        if (!nameSpan) return;
        nameSpan.innerHTML = `
            <input type="text" id="mgr-edit-${id}"
                style="width: 100%; padding: 2px 6px; border: 1px solid var(--primary-color); border-radius: 4px; background: var(--bg-input, #171717); color: var(--text-primary); font-size: 0.9rem;"
                onkeydown="if(event.key==='Enter'){event.preventDefault();blacklist.updateManager('${id}');}if(event.key==='Escape'){blacklist.loadManagersList();}">
        `;
        const input = document.getElementById('mgr-edit-' + id);
        input.value = currentName || '';
        input.focus();
        input.select();
    },

    async updateManager(id) {
        const input = document.getElementById('mgr-edit-' + id);
        if (!input) return;
        const newName = input.value.trim();
        if (!newName) { alert('Nome não pode ser vazio.'); return; }
        try {
            const res = await app.apiRequest('/api/blacklist/managers/' + id, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: newName })
            });
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.error || 'Erro ao atualizar nome.');
            }
            this.loadManagersList();
            this.loadManagers();
        } catch(e) {
            alert(e.message || 'Erro ao atualizar nome.');
        }
    },

    // Chamado pelo init() ou após atualizar a lista, para popular o select de Desmontagem
    async loadManagers() {
        try {
            const res = await app.apiRequest('/api/blacklist/managers');
            if (!res.ok) { window._activeManagers = []; return; }
            const managers = await res.json();
            window._activeManagers = Array.isArray(managers) ? managers : [];
        } catch(e) {
            console.error('Erro ao carregar gerentes globais:', e);
            window._activeManagers = [];
        }
    }
};

document.addEventListener('DOMContentLoaded', () => {
    blacklist.init();
});
