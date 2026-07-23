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
                <li style="display: flex; justify-content: space-between; padding: 0.5rem; border-bottom: 1px solid var(--border-color);">
                    <span>${app.escapeHtml(m.name)}</span>
                    <button class="btn btn-icon" style="color: var(--error-color);" onclick="blacklist.deleteManager(${m.id})" title="Remover">
                        <i class="fas fa-trash"></i>
                    </button>
                </li>
            `).join('');
        } catch(e) {
            listEl.innerHTML = '<li style="padding: 0.5rem 0; color: var(--error-color);">Erro ao carregar gerentes.</li>';
        }
    },

    async saveManager() {
        const nameInput = document.getElementById('newManagerName');
        const name = nameInput.value.trim();
        if (!name) {
            alert('Digite o nome do gerente.');
            return;
        }

        try {
            const btn = document.querySelector('#managerModal .btn-primary');
            const originalText = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

            await app.apiRequest('/api/blacklist/managers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name })
            });

            nameInput.value = '';
            this.loadManagersList();
            this.loadManagers(); // update dropdown in desmontagem
            
            btn.disabled = false;
            btn.innerHTML = originalText;
        } catch(e) {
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
