const blacklist = {
    init() {
        this.loadManagers();
    },

    async load() {
        const tbody = document.getElementById('blacklistTableBody');
        if (tbody) tbody.innerHTML = '<tr><td colspan="5" style="padding: 2rem; text-align: center;">Carregando...</td></tr>';
        try {
            const response = await app.apiRequest('/api/blacklist/stats');
            if (!response.ok) {
                const errText = await response.text();
                console.error('Blacklist stats error:', response.status, errText);
                if (tbody) tbody.innerHTML = `<tr><td colspan="5" style="padding: 2rem; text-align: center; color: var(--error-color);">Erro ${response.status}: ${errText}</td></tr>`;
                return;
            }
            const stats = await response.json();
            console.log('Blacklist stats loaded:', stats.length, 'managers');
            this.renderTable(stats);
        } catch (error) {
            console.error('Erro ao carregar black list:', error);
            if (tbody) tbody.innerHTML = `<tr><td colspan="5" style="padding: 2rem; text-align: center; color: var(--error-color);">Erro: ${error.message}</td></tr>`;
        }
    },

    renderTable(stats) {
        const tbody = document.getElementById('blacklistTableBody');
        if (!tbody) return;

        if (!stats || stats.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted" style="padding: 2rem;">Nenhum gerente cadastrado.</td></tr>';
            return;
        }

        tbody.innerHTML = stats.map(s => {
            const hasBreakages = s.breakages_count > 0;
            const hasTrocos = (s.linked_trocos || 0) > 0;
            const rowStyle = (hasBreakages || hasTrocos) ? '' : 'opacity: 0.5;';
            const replacementText = s.replacement_count > 0 
                ? `${s.replacement_count}x (R$ ${(s.total_replacement_value || 0).toFixed(2)})` 
                : '-';
            return `
                <tr style="${rowStyle}">
                    <td style="font-weight: 600;">${app.escapeHtml(s.manager_name)}</td>
                    <td style="text-align: center; font-weight: 600; color: ${hasTrocos ? 'var(--primary-color)' : 'var(--text-muted)'};">${hasTrocos ? s.linked_trocos : '-'}</td>
                    <td style="text-align: center;">${hasBreakages ? s.breakages_count : '-'}</td>
                    <td style="text-align: right; color: ${hasBreakages ? 'var(--error-color)' : 'var(--text-muted)'};">${hasBreakages ? 'R$ ' + (s.total_breakage_value || 0).toFixed(2) : '-'}</td>
                    <td style="text-align: right;">${replacementText}</td>
                </tr>
            `;
        }).join('');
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
            <input type="text" id="mgr-edit-${id}" value="${currentName}" 
                style="width: 100%; padding: 2px 6px; border: 1px solid var(--primary-color); border-radius: 4px; background: var(--bg-input, #171717); color: var(--text-primary); font-size: 0.9rem;"
                onkeydown="if(event.key==='Enter'){event.preventDefault();blacklist.updateManager('${id}');}if(event.key==='Escape'){blacklist.loadManagersList();}">
        `;
        const input = document.getElementById('mgr-edit-' + id);
        input.focus();
        input.select();
    },

    async updateManager(id) {
        const input = document.getElementById('mgr-edit-' + id);
        if (!input) return;
        const newName = input.value.trim();
        if (!newName) { alert('Nome não pode ser vazio.'); return; }
        try {
            await app.apiRequest('/api/blacklist/managers/' + id, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: newName })
            });
            this.loadManagersList();
            this.loadManagers();
        } catch(e) {
            alert('Erro ao atualizar nome.');
        }
    },

    // Chamado pelo init() ou após atualizar a lista, para popular o select de Desmontagem
    async loadManagers() {
        try {
            const res = await app.apiRequest('/api/blacklist/managers');
            const managers = await res.json();
            window._activeManagers = managers || [];
        } catch(e) {
            console.error('Erro ao carregar gerentes globais:', e);
            window._activeManagers = [];
        }
    }
};

document.addEventListener('DOMContentLoaded', () => {
    blacklist.init();
});
