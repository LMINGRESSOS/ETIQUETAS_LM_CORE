const fluxo = {
    data: [],

    initialized: false,

    async load() {
        if (!this.initialized) {
            this.init();
            return;
        }
        try {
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

        const tbody = document.getElementById('fluxoTableBody');
        let html = '';

        if (this.data.length === 0) {
            html = `<tr><td colspan="5" class="text-center text-muted">Nenhuma movimentação financeira encontrada.</td></tr>`;
        } else {
            this.data.forEach(item => {
                totalMontado += item.total_montado;
                totalDesmontado += item.total_desmontado;
                totalDiferenca += item.diferenca;

                // Diferença: < 0 (Perda = Vermelho), 0 (Empate = Verde), > 0 (Sobra = Azul/Warning)
                const diffColor = item.diferenca < 0 ? 'color: var(--error-color)' : item.diferenca === 0 ? 'color: var(--success-color)' : 'color: #3498db';
                const diffIcon = item.diferenca < 0 ? '🔴' : item.diferenca === 0 ? '✅' : '🔵';

                // Observação (clicável para edição)
                const obsText = item.observacao ? item.observacao : 'Adicionar...';
                const obsHtml = `<span style="font-size: 0.85rem; color: var(--text-muted); cursor: pointer; text-decoration: underline dotted; padding: 0.2rem;" onclick="fluxo.addObservation('${item.event_name}', '${item.event_id || ''}', '${(item.observacao || '').replace(/'/g, "\\'")}')" title="Clique para editar">${obsText}</span>`;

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

    async addObservation(eventName, eventId, currentObs) {
        const obs = prompt(`Observação para o evento "${eventName}":`, currentObs);
        
        // Se cancelou (null), não faz nada. Se for vazio, permite apagar.
        if (obs === null) return;

        try {
            const response = await app.apiRequest('/api/fluxo/observacao', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ event_name: eventName, event_id: eventId || null, observation: obs.trim() })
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
    }
};
