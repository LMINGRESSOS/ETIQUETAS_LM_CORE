const clientesModule = {
    FLUXO_ORDER: ['Muito Alto', 'Alto', 'Médio', 'Baixo'],
    clientsData: [],
    selectedClient: null,
    clientAssemblies: [],
    activeFluxoFilter: 'todos',
    collapsedFluxoGroups: new Set(),

    init() {
        this.loadClients();
    },

    async loadClients() {
        try {
            const res = await app.apiRequest('/api/clients');
            if (res.ok) {
                this.clientsData = await res.json();
                this.renderClientsList();
            } else {
                console.error('Erro ao carregar clientes B2B');
            }
        } catch (error) {
            console.error('Falha de rede ao carregar clientes:', error);
        }
    },

    normalizeFluxo(raw) {
        const clean = String(raw || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/\s+/g, '');
        if (clean === 'muitoalto') return 'Muito Alto';
        if (clean === 'alto') return 'Alto';
        if (clean === 'baixo') return 'Baixo';
        return 'Médio';
    },

    getFluxoColor(fluxo) {
        const norm = this.normalizeFluxo(fluxo);
        if (norm === 'Muito Alto') return '#ef4444';
        if (norm === 'Alto') return '#f59e0b';
        if (norm === 'Baixo') return '#10b981';
        return '#3b82f6';
    },

    setFluxoFilter(filterValue) {
        const next = (!filterValue || filterValue === 'todos' || this.activeFluxoFilter === filterValue)
            ? 'todos'
            : this.normalizeFluxo(filterValue);
        this.activeFluxoFilter = next;
        if (next !== 'todos') {
            this.collapsedFluxoGroups.delete(next);
        }
        this.renderClientsList();
    },

    toggleFluxoGroup(fluxoLevel) {
        const norm = this.normalizeFluxo(fluxoLevel);
        if (this.collapsedFluxoGroups.has(norm)) {
            this.collapsedFluxoGroups.delete(norm);
        } else {
            this.collapsedFluxoGroups.add(norm);
        }
        this.renderClientsList();
    },

    _renderClientCardHtml(client, fluxo, fluxoColor) {
        const safeName = app.escapeHtml(client.name || '');
        const jsName = safeName.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
        return `
            <div class="card cliente-card" onclick="b2b.showPartner('${client.id}', '${jsName}')">
                <div>
                    <h3 style="margin: 0 0 0.45rem 0; color: var(--primary);">${safeName}</h3>
                    <p style="margin: 0; font-size: 0.85rem; color: var(--text-secondary);">
                        📍 ${app.escapeHtml(client.cities || 'Local não informado')}
                    </p>
                </div>
                <div class="cliente-card-footer" onclick="event.stopPropagation()" onmousedown="event.stopPropagation()">
                    <span style="font-size: 0.76rem; font-weight: 600; color: var(--text-muted); display: inline-flex; align-items: center; gap: 0.35rem;">
                        <span id="cliente-fluxo-dot-${client.id}" class="clientes-fluxo-dot" style="background: ${fluxoColor};"></span>
                        Fluxo Espécie:
                    </span>
                    <select id="cliente-fluxo-sel-${client.id}" class="cliente-fluxo-select" onchange="clientesModule.updateClientFluxo('${client.id}', this.value)" style="border-left: 3px solid ${fluxoColor}; background-color: #171717; color: #f1f5f9; color-scheme: dark;">
                        <option value="Muito Alto" style="background-color: #171717; color: #f1f5f9;" ${fluxo === 'Muito Alto' ? 'selected' : ''}>Muito Alto</option>
                        <option value="Alto" style="background-color: #171717; color: #f1f5f9;" ${fluxo === 'Alto' ? 'selected' : ''}>Alto</option>
                        <option value="Médio" style="background-color: #171717; color: #f1f5f9;" ${fluxo === 'Médio' ? 'selected' : ''}>Médio</option>
                        <option value="Baixo" style="background-color: #171717; color: #f1f5f9;" ${fluxo === 'Baixo' ? 'selected' : ''}>Baixo</option>
                    </select>
                </div>
            </div>
        `;
    },

    renderClientsList() {
        const container = document.getElementById('clientes-list-container');
        if (!container) return;

        if (this.clientsData.length === 0) {
            container.innerHTML = `
                <div style="text-align: center; padding: 2rem; color: var(--text-muted);">
                    <p>Nenhum parceiro B2B cadastrado.</p>
                </div>
            `;
            return;
        }

        // Agrupar parceiros na ordem: Muito Alto -> Alto -> Médio -> Baixo
        const grouped = {
            'Muito Alto': [],
            'Alto': [],
            'Médio': [],
            'Baixo': []
        };

        this.clientsData.forEach(client => {
            const fluxo = this.normalizeFluxo(client.fluxo_especie);
            grouped[fluxo].push(client);
        });

        // Ordenar alfabeticamente os parceiros dentro de cada grupo de fluxo
        this.FLUXO_ORDER.forEach(level => {
            grouped[level].sort((a, b) =>
                String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR', { sensitivity: 'base' })
            );
        });

        // Barra superior de resumo e filtro rapido na ordem Muito Alto -> Baixo
        let html = '<div class="clientes-fluxo-pills">';
        const isAllActive = this.activeFluxoFilter === 'todos';
        html += `
            <button type="button" class="clientes-fluxo-pill no-cooldown ${isAllActive ? 'active' : ''}" style="--pill-color: var(--primary);" onclick="clientesModule.setFluxoFilter('todos')">
                <span>Todos</span>
                <span class="clientes-fluxo-count">${this.clientsData.length}</span>
            </button>
        `;
        this.FLUXO_ORDER.forEach(level => {
            const color = this.getFluxoColor(level);
            const count = grouped[level].length;
            const isActive = this.activeFluxoFilter === level;
            html += `
                <button type="button" class="clientes-fluxo-pill no-cooldown ${isActive ? 'active' : ''}" style="--pill-color: ${color};" onclick="clientesModule.setFluxoFilter('${level}')">
                    <span class="clientes-fluxo-dot" style="background: ${color};"></span>
                    <span>${level}</span>
                    <span class="clientes-fluxo-count">${count}</span>
                </button>
            `;
        });
        html += '</div>';

        // Renderizar secoes agrupadas de Muito Alto para Baixo
        const levelsToRender = this.activeFluxoFilter === 'todos'
            ? this.FLUXO_ORDER.filter(level => grouped[level].length > 0)
            : [this.activeFluxoFilter];

        html += '<div class="clientes-groups-wrapper">';
        levelsToRender.forEach(level => {
            const list = grouped[level] || [];
            const color = this.getFluxoColor(level);
            const isCollapsed = this.collapsedFluxoGroups.has(level);
            const countLabel = `${list.length} ${list.length === 1 ? 'parceiro' : 'parceiros'}`;

            html += `
                <div class="clientes-group-section">
                    <div class="clientes-group-header" style="--group-color: ${color};" onclick="clientesModule.toggleFluxoGroup('${level}')" title="Clique para expandir ou recolher este grupo">
                        <div class="clientes-group-title-wrap">
                            <span class="clientes-fluxo-dot" style="background: ${color}; width: 10px; height: 10px;"></span>
                            <h3 class="clientes-group-title">Fluxo ${level}</h3>
                            <span class="clientes-group-badge" style="background: ${color}20; color: ${color}; border-color: ${color}45;">${countLabel}</span>
                        </div>
                        <i class="fas fa-chevron-${isCollapsed ? 'right' : 'down'}" style="font-size: 0.8rem; color: var(--text-muted);"></i>
                    </div>
            `;

            if (!isCollapsed) {
                if (list.length === 0) {
                    html += `
                        <div style="padding: 1.25rem; text-align: center; color: var(--text-muted); font-size: 0.88rem; background: var(--bg-tertiary); border: 1px dashed var(--border-color); border-radius: var(--radius-md);">
                            Nenhum parceiro classificado com Fluxo ${level}.
                        </div>
                    `;
                } else {
                    html += '<div class="clientes-grid">';
                    list.forEach(client => {
                        html += this._renderClientCardHtml(client, level, color);
                    });
                    html += '</div>';
                }
            }

            html += '</div>';
        });
        html += '</div>';

        container.innerHTML = html;
    },

    async updateClientFluxo(id, newFluxo) {
        if (!id) return;
        const normalized = this.normalizeFluxo(newFluxo);
        const target = this.clientsData.find(c => String(c.id) === String(id));
        const previousFluxo = target ? this.normalizeFluxo(target.fluxo_especie) : 'Médio';

        if (target) target.fluxo_especie = normalized;
        if (this.selectedClient && String(this.selectedClient.id) === String(id)) {
            this.selectedClient.fluxo_especie = normalized;
        }

        const prevScrollY = window.scrollY;
        this.renderClientsList();
        window.scrollTo(0, prevScrollY);

        const b2bSel = document.getElementById('b2bPartnerFluxoSelect');
        if (b2bSel && window.b2b && String(b2b.currentClientId) === String(id)) {
            b2bSel.value = normalized;
        }

        try {
            const res = await app.apiRequest(`/api/clients/${id}/fluxo`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ fluxo_especie: normalized })
            });
            if (!res.ok) throw new Error('Falha ao salvar fluxo do parceiro');

            if (window.calculoTrocoModule) {
                if (Array.isArray(calculoTrocoModule._clientsList)) {
                    const ctClient = calculoTrocoModule._clientsList.find(c => String(c.id) === String(id));
                    if (ctClient) ctClient.fluxo_especie = normalized;
                }
                const pInput = document.getElementById('ct-partnerInput');
                if (pInput && target && pInput.value.trim().toLowerCase() === target.name.trim().toLowerCase()) {
                    const b3El = document.getElementById('ct-b3');
                    if (b3El) {
                        b3El.value = normalized;
                        calculoTrocoModule.calculate();
                    }
                }
            }

            if (typeof utils !== 'undefined' && typeof utils.showToast === 'function') {
                utils.showToast(`Fluxo de "${target ? target.name : 'Parceiro'}" alterado para ${normalized}!`, 'success');
            }
        } catch (err) {
            console.error('Erro ao atualizar fluxo do parceiro:', err);
            if (target) target.fluxo_especie = previousFluxo;
            if (this.selectedClient && String(this.selectedClient.id) === String(id)) {
                this.selectedClient.fluxo_especie = previousFluxo;
            }
            if (b2bSel && window.b2b && String(b2b.currentClientId) === String(id)) {
                b2bSel.value = previousFluxo;
            }
            this.renderClientsList();
            alert('Não foi possível salvar o fluxo do parceiro.');
            await this.loadClients();
        }
    },

    openCreateModal() {
        document.getElementById('cliente-modalTitle').textContent = 'Novo Parceiro B2B';
        document.getElementById('cliente-modalId').value = '';
        document.getElementById('cliente-modalNome').value = '';
        document.getElementById('cliente-modalCidades').value = '';
        const fluxoEl = document.getElementById('cliente-modalFluxo');
        if (fluxoEl) fluxoEl.value = 'Médio';
        document.getElementById('cliente-modal').style.display = 'flex';
        setTimeout(() => document.getElementById('cliente-modalNome').focus(), 100);
    },

    openEditModal(client = null) {
        if (typeof client === 'string' || typeof client === 'number') {
            client = this.clientsData.find(c => String(c.id) === String(client));
        }
        client = client || this.selectedClient;
        if (!client) return;
        document.getElementById('cliente-modalTitle').textContent = 'Editar Parceiro B2B';
        document.getElementById('cliente-modalId').value = client.id;
        document.getElementById('cliente-modalNome').value = client.name;
        document.getElementById('cliente-modalCidades').value = client.cities || '';
        const fluxoEl = document.getElementById('cliente-modalFluxo');
        if (fluxoEl) fluxoEl.value = this.normalizeFluxo(client.fluxo_especie);
        document.getElementById('cliente-modal').style.display = 'flex';
        setTimeout(() => document.getElementById('cliente-modalNome').focus(), 100);
    },

    closeCreateModal() {
        document.getElementById('cliente-modal').style.display = 'none';
    },

    async saveClient() {
        const id = document.getElementById('cliente-modalId').value;
        const name = document.getElementById('cliente-modalNome').value.trim();
        const cities = document.getElementById('cliente-modalCidades').value.trim();
        const fluxoEl = document.getElementById('cliente-modalFluxo');
        const fluxo_especie = this.normalizeFluxo(fluxoEl ? fluxoEl.value : 'Médio');

        if (!name) {
            alert('O nome do parceiro é obrigatório.');
            return;
        }

        try {
            const btn = document.getElementById('btnSaveClient');
            if(btn) { btn.disabled = true; btn.textContent = 'Salvando...'; }

            const method = id ? 'PUT' : 'POST';
            const url = id ? `/api/clients/${id}` : '/api/clients';

            const res = await app.apiRequest(url, {
                method: method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, cities, fluxo_especie })
            });

            if (res.ok) {
                const savedData = await res.json();
                const newId = id || savedData.id;
                alert(id ? 'Cliente atualizado com sucesso!' : 'Cliente criado com sucesso!');
                this.closeCreateModal();
                
                // Refresh data
                await this.loadClients();
                
                // If we were editing the selected client, update the profile view
                if (id && this.selectedClient && String(this.selectedClient.id) === String(id)) {
                    this.selectedClient = this.clientsData.find(c => String(c.id) === String(id)) || this.selectedClient;
                    document.getElementById('profile-clientName').textContent = this.selectedClient.name;
                    document.getElementById('profile-clientCities').textContent = this.selectedClient.cities || 'Cidades não informadas';
                }

                // If B2B dashboard is open for this client, update it too
                if (window.b2b && (String(b2b.currentClientId) === String(id) || String(b2b.partnerId) === String(id))) {
                    b2b.currentClientName = name;
                    b2b.partnerName = name;
                    const b2bHeader = document.getElementById('b2bPartnerName');
                    if (b2bHeader) b2bHeader.textContent = name;
                    const b2bFluxo = document.getElementById('b2bPartnerFluxoSelect');
                    if (b2bFluxo) b2bFluxo.value = fluxo_especie;
                }

                if (window.calculoTrocoModule) {
                    calculoTrocoModule.reloadClientsDropdown(newId);
                }
            } else {
                alert(id ? 'Erro ao atualizar cliente.' : 'Erro ao salvar cliente.');
            }
        } catch (error) {
            console.error('Erro ao salvar:', error);
            alert(`Falha na comunicação com o servidor: ${error.message}`);
        } finally {
            const btn = document.getElementById('btnSaveClient');
            if(btn) { btn.disabled = false; btn.textContent = 'Salvar Parceiro'; }
        }
    },

    async openClientProfile(id) {
        this.selectedClient = this.clientsData.find(c => String(c.id) === String(id));
        if (!this.selectedClient) return;

        // Fetch assemblies BEFORE opening the profile
        try {
            const res = await app.apiRequest(`/api/assemblies?client_id=${id}`);
            if (res.ok) {
                this.clientAssemblies = await res.json();
                
                if (this.clientAssemblies.length === 0) {
                    if (confirm('Este parceiro não tem nenhum troco/evento atrelado. Deseja excluir este parceiro?')) {
                        this.deleteClient(id);
                    }
                    return; // DO NOT ADVANCE
                }

                // Show Profile Section, hide List Section
                document.getElementById('clientes-list-section').style.display = 'none';
                document.getElementById('clientes-profile-section').style.display = 'block';

                // Update Headers
                document.getElementById('profile-clientName').textContent = this.selectedClient.name;
                document.getElementById('profile-clientCities').textContent = this.selectedClient.cities || 'Cidades não informadas';
                
                // Update Delete Button Handler
                const deleteBtn = document.getElementById('btnDeleteClient');
                if (deleteBtn) {
                    deleteBtn.onclick = () => this.deleteClient(id);
                }

                this.renderProfileDashboard();
            } else {
                console.error('Erro ao carregar montagens do cliente');
                alert('Erro ao carregar dados do parceiro.');
            }
        } catch (error) {
            console.error('Erro na requisição das montagens do cliente:', error);
            alert('Falha na comunicação com o servidor ao carregar histórico.');
        }
    },

    closeClientProfile() {
        this.selectedClient = null;
        this.clientAssemblies = [];
        document.getElementById('clientes-profile-section').style.display = 'none';
        document.getElementById('clientes-list-section').style.display = 'block';
    },

    async deleteClient(id) {
        if (!confirm('Tem certeza que deseja excluir este parceiro B2B?')) return;

        try {
            const res = await app.apiRequest(`/api/clients/${id}`, { method: 'DELETE' });
            
            if (res.ok) {
                alert('Parceiro excluído com sucesso!');
                this.closeClientProfile();
                this.loadClients();
            } else {
                const data = await res.json();
                alert(data.error || 'Erro ao excluir parceiro.');
            }
        } catch (error) {
            console.error('Erro ao excluir parceiro:', error);
            alert(`Falha na comunicação: ${error.message}`);
        }
    },

    renderProfileDashboard() {
        const assemblies = this.clientAssemblies;
        
        // Global Averages & Totals
        const totalEvents = assemblies.length;
        const totalValue = assemblies.reduce((sum, a) => sum + (parseFloat(a.total_value) || 0), 0);

        let totalEstacionamento = 0;
        let totalCaixasDuo = 0;
        let totalCaixasKilo = 0;
        let totalBilheterias = 0;

        assemblies.forEach(a => {
            if (a.event_parameters) {
                try {
                    const params = JSON.parse(a.event_parameters);
                    totalEstacionamento += (params.estacionamento || 0);
                    totalCaixasDuo += (params.caixas_duo || 0);
                    totalCaixasKilo += (params.caixas_kilo || 0);
                    totalBilheterias += (params.bilheteria || 0);
                } catch(e) {}
            }
        });

        const totalBlocos = totalEstacionamento + totalCaixasDuo + totalCaixasKilo + totalBilheterias;
        const avgValue = totalBlocos > 0 ? (totalValue / totalBlocos) : 0;

        const avgEstacionamento = totalEvents > 0 ? (totalEstacionamento / totalEvents).toFixed(1) : 0;
        const avgCaixasDuo = totalEvents > 0 ? (totalCaixasDuo / totalEvents).toFixed(1) : 0;
        const avgCaixasKilo = totalEvents > 0 ? (totalCaixasKilo / totalEvents).toFixed(1) : 0;
        const avgBilheterias = totalEvents > 0 ? (totalBilheterias / totalEvents).toFixed(1) : 0;

        // Render Stats Blocks
        document.getElementById('profile-stats').innerHTML = `
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem; margin-bottom: 1.5rem;">
                <div class="card" style="text-align: center; background: var(--bg-surface); border-top: 4px solid var(--primary);">
                    <h4 style="margin:0; color: var(--text-muted); font-size: 0.9rem;">Eventos (Montagens)</h4>
                    <p style="font-size: 1.8rem; font-weight: bold; margin: 0.5rem 0 0 0;">${totalEvents}</p>
                </div>
                <div class="card" style="text-align: center; background: var(--bg-surface); border-top: 4px solid #00b050;">
                    <h4 style="margin:0; color: var(--text-muted); font-size: 0.9rem;">Total Transacionado</h4>
                    <p style="font-size: 1.5rem; font-weight: bold; margin: 0.5rem 0 0 0; color: #00b050;">${dashboard.formatCurrency(totalValue)}</p>
                </div>
                <div class="card" style="text-align: center; background: var(--bg-surface); border-top: 4px solid #f39c12;">
                    <h4 style="margin:0; color: var(--text-muted); font-size: 0.9rem;">Média por caixa</h4>
                    <p style="font-size: 1.5rem; font-weight: bold; margin: 0.5rem 0 0 0; color: #f39c12;">${dashboard.formatCurrency(avgValue)}</p>
                </div>
            </div>

            <h4 style="margin-bottom: 0.5rem;">Médias Estruturais por Evento</h4>
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 1rem; margin-bottom: 2rem;">
                <div style="background: var(--bg-color); padding: 0.8rem; border-radius: 6px; border: 1px solid var(--border-color); text-align: center;">
                    <div style="font-size: 0.8rem; color: var(--text-muted);">Caixas DUO</div>
                    <div style="font-size: 1.2rem; font-weight: bold;">${avgCaixasDuo}</div>
                </div>
                <div style="background: var(--bg-color); padding: 0.8rem; border-radius: 6px; border: 1px solid var(--border-color); text-align: center;">
                    <div style="font-size: 0.8rem; color: var(--text-muted);">Caixas KILO</div>
                    <div style="font-size: 1.2rem; font-weight: bold;">${avgCaixasKilo}</div>
                </div>
                <div style="background: var(--bg-color); padding: 0.8rem; border-radius: 6px; border: 1px solid var(--border-color); text-align: center;">
                    <div style="font-size: 0.8rem; color: var(--text-muted);">Bilheterias</div>
                    <div style="font-size: 1.2rem; font-weight: bold;">${avgBilheterias}</div>
                </div>
                <div style="background: var(--bg-color); padding: 0.8rem; border-radius: 6px; border: 1px solid var(--border-color); text-align: center;">
                    <div style="font-size: 0.8rem; color: var(--text-muted);">Estacionamentos</div>
                    <div style="font-size: 1.2rem; font-weight: bold;">${avgEstacionamento}</div>
                </div>
            </div>
        `;

        // Render Table
        const tbody = document.getElementById('profile-history-table');
        if (assemblies.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">Nenhum evento registrado para este cliente.</td></tr>';
            return;
        }

        let html = '';
        assemblies.forEach(a => {
            let paramsHtml = '<span class="text-muted text-sm">Sem dados est.</span>';
            if (a.event_parameters) {
                try {
                    const p = JSON.parse(a.event_parameters);
                    paramsHtml = `<small>DUO: <b>${p.caixas_duo||0}</b> | KILO: <b>${p.caixas_kilo||0}</b> | Bilhet: <b>${p.bilheteria||0}</b> | Estac: <b>${p.estacionamento||0}</b></small>`;
                } catch(e){}
            }

            html += `
                <tr>
                    <td>${utils.formatDateTime(a.created_at)}</td>
                    <td><strong>${app.escapeHtml(a.event_name || '')}</strong></td>
                    <td style="color: var(--success-color); font-weight: bold;">${dashboard.formatCurrency(a.total_value)}</td>
                    <td>${paramsHtml}</td>
                </tr>
            `;
        });
        tbody.innerHTML = html;
    }
};

window.clientesModule = clientesModule;
