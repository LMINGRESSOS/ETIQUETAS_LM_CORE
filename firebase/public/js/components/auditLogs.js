// Componente de Logs de Auditoria
const auditLogs = {
    logs: [],

    async loadLogs() {
        if (app.user.role !== 'master') return;

        try {
            const action = document.getElementById('filterAction').value;
            const entityType = document.getElementById('filterEntityType').value;
            const startDate = document.getElementById('filterLogsStartDate').value;
            const endDate = document.getElementById('filterLogsEndDate').value;

            let url = '/api/logs?';
            const params = new URLSearchParams();

            if (action) params.append('action', action);
            if (entityType) params.append('entity_type', entityType);
            if (startDate) params.append('start_date', startDate);
            if (endDate) params.append('end_date', endDate);

            const response = await app.apiRequest(url + params.toString());

            if (response.ok) {
                this.logs = await response.json();
                this.renderLogs();
            }
        } catch (error) {
            console.error('Erro ao carregar logs:', error);
        }
    },

    renderLogs() {
        const tbody = document.getElementById('logsTableBody');

        if (this.logs.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">Nenhum log encontrado</td></tr>';
            return;
        }

        tbody.innerHTML = this.logs.map(log => {
            const changes = log.changes ? this.formatChanges(log.changes) : '-';

            return `
        <tr>
          <td>${utils.formatDateTime(log.timestamp)}</td>
          <td>${app.escapeHtml(log.username || '-')}</td>
          <td><span style="text-transform: uppercase; font-weight: 600;">${this.getActionBadge(log.action)}</span></td>
          <td>${app.escapeHtml(log.entity_type || '-')}</td>
          <td>${log.entity_id ? '#' + app.escapeHtml(log.entity_id) : '-'}</td>
          <td style="max-width: 300px; overflow: hidden; text-overflow: ellipsis;">${changes}</td>
        </tr>
      `;
        }).join('');
    },

    getActionBadge(action) {
        const badges = {
            'login': '🔑 Login',
            'create': '➕ Criar',
            'update': '✏️ Atualizar',
            'delete': '🗑️ Deletar'
        };
        return badges[action] || app.escapeHtml(action || '-');
    },

    formatChanges(changesJson) {
        try {
            const changes = JSON.parse(changesJson);
            if (Object.keys(changes).length === 0) return '-';

            const fieldMap = {
                'note_type': 'Tipo',
                'generation_datetime': 'Data Geração',
                'room_time': 'Hora Sala',
                'time_matches': 'Horário Condiz?',
                'barcode_data': 'Código',
                'username': 'Usuário',
                'role': 'Perfil',
                'passwordChanged': 'Senha Alterada'
            };

            const translateValue = (key, val) => {
                if (val === null || val === 'null') return '<em>Vazio</em>';
                if (key === 'time_matches' || key === 'passwordChanged') {
                    return (val === true || val === 'true' || val === 1) ? 'Sim' : 'Não';
                }
                if (key === 'role') {
                    return val === 'master' ? 'Master' : (val === 'editor' ? 'Editor' : app.escapeHtml(val));
                }
                // Date heuristic
                if (typeof val === 'string' && val.match(/^\d{4}-\d{2}-\d{2}T/)) {
                    return utils.formatDateTime(val);
                }
                return app.escapeHtml(typeof val === 'object' ? JSON.stringify(val) : val);
            };

            return Object.entries(changes).map(([key, value]) => {
                const label = app.escapeHtml(fieldMap[key] || key);

                if (typeof value === 'object' && value !== null && value.from !== undefined) {
                    const from = translateValue(key, value.from);
                    const to = translateValue(key, value.to);
                    return `<div><strong>${label}</strong>: ${from} ➝ ${to}</div>`;
                }
                const val = translateValue(key, value);
                return `<div><strong>${label}</strong>: ${val}</div>`;
            }).join('');
        } catch (e) {
            return app.escapeHtml(changesJson);
        }
    },

    applyFilters() {
        this.loadLogs();
    }
};
