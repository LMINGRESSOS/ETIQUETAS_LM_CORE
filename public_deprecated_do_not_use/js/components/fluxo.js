const fluxo = {
    data: [],

    initialized: false,

    async load() {
        if (typeof app !== 'undefined' && app.showLoading) app.showLoading();
        try {
            if (!this.initialized) {
                this.init();
            }
            let url = '/api/fluxo?';
            const params = new URLSearchParams();
            
            const startDate = document.getElementById('fluxoFilterStartDate');
            const endDate = document.getElementById('fluxoFilterEndDate');
            
            if (startDate && startDate.value) params.append('start_date', startDate.value);
            if (endDate && endDate.value) params.append('end_date', endDate.value);
            
            const response = await app.apiRequest(url + params.toString());
            if (response.ok) {
                this.data = await response.json();
                this.render();
            } else {
                console.error('Erro ao carregar dados do fluxo');
            }
        } catch (error) {
            console.error('Erro na requisição do fluxo:', error);
        }
        
        await this.loadLedgerData();
        if (typeof app !== 'undefined' && app.hideLoading) app.hideLoading();
    },

    applyPresetFilter() {
        const preset = document.getElementById('fluxoFilterPreset').value;
        const startDateEl = document.getElementById('fluxoFilterStartDate');
        const endDateEl = document.getElementById('fluxoFilterEndDate');
        
        const today = new Date();
        const year = today.getFullYear();
        const month = String(today.getMonth() + 1).padStart(2, '0');
        
        if (preset === 'todos') {
            startDateEl.value = '';
            endDateEl.value = '';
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
            // Semana de quinta a quarta (getDay: 0=Dom,1=Seg,...,4=Qui)
            const dayOfWeek = today.getDay(); // 0-6
            // Calcular quantos dias voltar até a quinta-feira mais recente
            const diffToThursday = (dayOfWeek + 7 - 4) % 7; // dias desde a última quinta
            const firstDayOfWeek = new Date(today);
            firstDayOfWeek.setDate(today.getDate() - diffToThursday); // Quinta
            const lastDayOfWeek = new Date(firstDayOfWeek);
            lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 6); // Quarta seguinte
            
            startDateEl.value = `${firstDayOfWeek.getFullYear()}-${String(firstDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(firstDayOfWeek.getDate()).padStart(2, '0')}`;
            endDateEl.value = `${lastDayOfWeek.getFullYear()}-${String(lastDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(lastDayOfWeek.getDate()).padStart(2, '0')}`;
        }
        
        this.load();
    },

    init() {
        this.initialized = true;
        // Inicializa com "Esta Semana" por padrão (que está marcado como selected no HTML)
        this.applyPresetFilter();
    },

    render() {
        let totalMontado = 0;
        let totalDesmontado = 0;
        let totalDiferenca = 0;

        const filterVal = document.getElementById('fluxoFilterDiferenca') ? document.getElementById('fluxoFilterDiferenca').value : 'todos';
        const filteredData = this.data.filter(item => {
            if (filterVal === 'positivos') return item.diferenca > 0;
            if (filterVal === 'negativos') return item.diferenca < 0;
            if (filterVal === 'zero') return item.diferenca === 0;
            return true;
        });

        const tbody = document.getElementById('fluxoTableBody');
        let html = '';

        if (filteredData.length === 0) {
            html = `<tr><td colspan="5" class="text-center text-muted">Nenhuma movimentação financeira encontrada.</td></tr>`;
        } else {
            filteredData.forEach(item => {
                totalMontado += item.total_montado;
                totalDesmontado += item.total_desmontado;
                totalDiferenca += item.diferenca;

                // Diferença: < 0 (Perda = Vermelho), 0 (Empate = Verde), > 0 (Sobra = Azul/Warning)
                let diffColor, diffIcon;
                if (item.diferenca < 0) {
                    diffColor = 'color: var(--error-color)';
                    diffIcon = '🔴';
                } else if (item.diferenca > 0) {
                    diffColor = 'color: #3498db'; // Azul
                    diffIcon = '🔵';
                } else {
                    diffColor = 'color: var(--success-color)';
                    diffIcon = '✅';
                }
                const finalIcon = item.is_finalized ? ' 🔒' : '';
                diffIcon += finalIcon;

                // Observação (clicável para edição)
                const obsText = item.observacao ? item.observacao : 'Adicionar...';
                const obsHtml = `<span style="font-size: 0.85rem; color: var(--text-muted); cursor: pointer; text-decoration: underline dotted; padding: 0.2rem;" onclick="fluxo.addObservation('${item.event_name}', '${(item.observacao || '').replace(/'/g, "\\'")}', '${item.event_id || ''}')" title="Clique para editar">${obsText}</span>`;

                // Justificativas da desmontagem (se houver)
                let justHtml = '';
                if (item.justificativas && item.justificativas.length > 0) {
                    const justItems = item.justificativas.map(j => 
                        `<div style="display: flex; align-items: flex-start; gap: 0.3rem; margin-top: 0.3rem;">
                            <span style="flex-shrink: 0;">⚠️</span>
                            <span style="font-size: 0.8rem; color: var(--error-color); font-weight: 500; word-break: break-word;">${j}</span>
                        </div>`
                    ).join('');
                    justHtml = `<div style="margin-top: 0.4rem; padding-top: 0.4rem; border-top: 1px dashed var(--border-color);">
                        <span style="font-size: 0.7rem; font-weight: 700; color: var(--error-color); text-transform: uppercase; letter-spacing: 0.5px;">Justificativa Desmontagem</span>
                        ${justItems}
                    </div>`;
                }

                html += `
                    <tr>
                        <td style="word-break: break-word;"><strong>${item.event_name}</strong></td>
                        <td style="text-align: right; color: var(--primary-color); white-space: nowrap;"><strong>${this.formatCurrency(item.total_montado)}</strong></td>
                        <td style="text-align: right; color: var(--success-color); white-space: nowrap;"><strong>${this.formatCurrency(item.total_desmontado)}</strong></td>
                        <td style="text-align: right; font-weight: bold; white-space: nowrap; ${diffColor}">${diffIcon} ${this.formatCurrency(item.diferenca)}</td>
                        <td style="text-align: center; word-break: break-word;">${obsHtml}${justHtml}</td>
                    </tr>
                `;
            });
        }

        tbody.innerHTML = html;

        // Atualizar cards
        document.getElementById('fluxoTotalMontado').textContent = this.formatCurrency(totalMontado);
        document.getElementById('fluxoTotalDesmontado').textContent = this.formatCurrency(totalDesmontado);
        document.getElementById('fluxoTotalSaldo').textContent = this.formatCurrency(totalDiferenca);

        // Atualizar cor do saldo/diferença geral
        const cardSaldo = document.getElementById('fluxoCardSaldo');
        if (totalDiferenca < 0) {
            cardSaldo.style.background = 'var(--error-color)';
        } else if (totalDiferenca === 0) {
            cardSaldo.style.background = 'var(--success-color)';
        } else {
            cardSaldo.style.background = '#3498db';
        }
    },

    formatCurrency(value) {
        return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
    },

    async addObservation(eventName, currentObs, eventId) {
        const obs = prompt(`Observação para o evento "${eventName}":`, currentObs);
        
        // Se cancelou (null), não faz nada. Se for vazio, permite apagar.
        if (obs === null) return;

        try {
            const payload = { event_name: eventName, observation: obs.trim() };
            if (eventId) payload.event_id = eventId;
            const response = await app.apiRequest('/api/fluxo/observacao', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (response.ok) {
                this.load(); // recarregar dados
            } else {
                alert('Erro ao salvar observação');
            }
        } catch (error) {
            console.error('Erro ao enviar observação:', error);
            alert('Falha ao salvar observação');
        }
    },

    openLedgerModal() {
        document.getElementById('ledger-modal').style.display = 'flex';
        this.loadLedgerData();
    },

    async loadLedgerData() {
        try {
            const response = await app.apiRequest('/api/cash-ledger');
            if (response.ok) {
                const data = await response.json();
                
                const saldoEl = document.getElementById('fluxoSaldoCaixa');
                if (saldoEl) saldoEl.textContent = this.formatCurrency(data.balance);

                const tbody = document.getElementById('ledger-table-body');
                if (tbody) {
                    if (data.ledger.length === 0) {
                        tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted">Nenhuma movimentação registrada.</td></tr>`;
                    } else {
                        tbody.innerHTML = data.ledger.map(entry => {
                            const date = new Date(entry.created_at).toLocaleString('pt-BR');
                            let typeText = '';
                            let color = '';
                            if (entry.type === 'manual_in') { typeText = 'Entrada Manual'; color = 'var(--success-color)'; }
                            else if (entry.type === 'manual_out') { typeText = 'Saída Manual'; color = 'var(--error-color)'; }
                            else if (entry.type === 'auto_in') { typeText = 'Sobra Automática'; color = 'var(--success-color)'; }
                            else if (entry.type === 'auto_out') { typeText = 'Quebra Automática'; color = 'var(--error-color)'; }
                            else { typeText = entry.type; color = 'var(--text-color)'; }

                            return `
                                <tr>
                                    <td>${date}</td>
                                    <td style="color: ${color};">${typeText}</td>
                                    <td>${entry.description}</td>
                                    <td style="text-align: right; color: ${color};"><strong>${this.formatCurrency(entry.amount)}</strong></td>
                                    <td>${entry.created_by_username || 'Sistema'}</td>
                                </tr>
                            `;
                        }).join('');
                    }
                }
            }
        } catch (error) {
            console.error('Erro ao carregar saldo do caixa:', error);
        }
    },

    async addManualLedgerEntry() {
        const type = document.getElementById('ledger-new-type').value;
        const amount = document.getElementById('ledger-new-amount').value;
        const desc = document.getElementById('ledger-new-desc').value;

        if (!amount || amount <= 0) {
            alert('Insira um valor válido');
            return;
        }
        if (!desc.trim()) {
            alert('A descrição é obrigatória');
            return;
        }

        try {
            const response = await app.apiRequest('/api/cash-ledger/manual', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type, amount: parseFloat(amount), description: desc })
            });

            if (response.ok) {
                document.getElementById('ledger-new-amount').value = '';
                document.getElementById('ledger-new-desc').value = '';
                this.loadLedgerData();
            } else {
                const data = await response.json();
                alert(data.error || 'Erro ao adicionar movimentação');
            }
        } catch (error) {
            console.error('Erro:', error);
            alert('Falha ao adicionar movimentação');
        }
    }
};
