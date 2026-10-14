// Componente de Gerenciamento de Usuários
const userManagement = {
    users: [],

    async loadUsers() {
        if (app.user.role !== 'master') return;

        try {
            const response = await app.apiRequest('/api/users');

            if (response.ok) {
                this.users = await response.json();
                this.renderUsers();
            }
        } catch (error) {
            console.error('Erro ao carregar usuários:', error);
        }
    },

    renderUsers() {
        const tbody = document.getElementById('usersTableBody');

        if (this.users.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Nenhum usuário encontrado</td></tr>';
            return;
        }

        tbody.innerHTML = this.users.map(user => `
      <tr>
        <td>#${app.escapeHtml(user.id)}</td>
        <td>${app.escapeHtml(user.username)}</td>
        <td><span class="badge badge-${app.escapeHtml(user.role)}">${app.escapeHtml(user.role)}</span></td>
        <td>${utils.formatDateTime(user.created_at)}</td>
        <td>
          ${String(user.id) !== String(app.user.id) ? `
            <div style="display: flex; gap: 0.5rem;">
                <button class="btn btn-secondary" style="padding: 0.5rem 1rem; font-size: 0.875rem;" onclick="userManagement.editUser('${user.id}')">
                  Editar
                </button>
                <button class="btn btn-danger" style="padding: 0.5rem 1rem; font-size: 0.875rem;" onclick="userManagement.deleteUser('${user.id}')">
                  Deletar
                </button>
            </div>
          ` : '<span class="text-muted">Você</span>'}
        </td>
      </tr>
    `).join('');
    },

    editUser(id) {
        const user = this.users.find(u => String(u.id) === String(id));
        if (user) {
            this.openModal(user);
        }
    },

    openModal(user = null) {
        const modal = document.getElementById('userModal');
        const form = document.getElementById('userForm');
        const title = modal.querySelector('h2');
        const submitBtn = form.querySelector('button[type="submit"]');

        utils.hideError('userFormError');
        form.reset();

        if (user) {
            title.textContent = 'Editar Usuário';
            submitBtn.textContent = 'Salvar Alterações';
            form.dataset.mode = 'edit';
            form.dataset.userId = user.id;

            document.getElementById('newUsername').value = user.username;
            document.getElementById('newPassword').placeholder = 'Deixe em branco para manter a senha';
            document.getElementById('newPassword').removeAttribute('required');

            // Set role
            if (user.role === 'master') document.getElementById('roleMaster').checked = true;
            if (user.role === 'editor') document.getElementById('roleEditor').checked = true;
        } else {
            title.textContent = 'Novo Usuário';
            submitBtn.textContent = 'Criar Usuário';
            form.dataset.mode = 'create';
            delete form.dataset.userId;

            document.getElementById('newPassword').placeholder = '';
            document.getElementById('newPassword').setAttribute('required', 'required');
            document.getElementById('roleEditor').checked = true;
        }

        modal.classList.add('active');
    },

    closeModal() {
        document.getElementById('userModal').classList.remove('active');
    },

    async deleteUser(id) {
        if (!confirm('Tem certeza que deseja deletar este usuário?')) {
            return;
        }

        try {
            const response = await app.apiRequest(`/api/users/${id}`, {
                method: 'DELETE'
            });

            if (response.ok) {
                this.loadUsers();
            } else {
                const data = await response.json();
                alert('Erro ao deletar usuário: ' + data.error);
            }
        } catch (error) {
            console.error('Erro ao deletar usuário:', error);
            alert('Erro ao deletar usuário');
        }
    }
};

// Form handler
document.addEventListener('DOMContentLoaded', () => {
    const userForm = document.getElementById('userForm');

    userForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        utils.hideError('userFormError');

        const username = document.getElementById('newUsername').value;
        const password = document.getElementById('newPassword').value;
        const role = document.querySelector('input[name="role"]:checked').value;
        const mode = userForm.dataset.mode;

        try {
            let response;
            if (mode === 'edit') {
                const userId = userForm.dataset.userId;
                const body = { username, role };
                if (password) body.password = password;

                response = await app.apiRequest(`/api/users/${userId}`, {
                    method: 'PUT',
                    body: JSON.stringify(body)
                });
            } else {
                response = await app.apiRequest('/api/users', {
                    method: 'POST',
                    body: JSON.stringify({ username, password, role })
                });
            }

            if (response.ok) {
                userManagement.closeModal();
                userManagement.loadUsers();
            } else {
                const data = await response.json();
                utils.showError('userFormError', data.error || 'Erro ao salvar usuário');
            }
        } catch (error) {
            console.error('Erro ao salvar usuário:', error);
            utils.showError('userFormError', 'Erro ao conectar com o servidor');
        }
    });
});
