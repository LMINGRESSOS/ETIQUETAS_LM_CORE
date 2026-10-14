const fluxo = {
    data: [],
    sortColumn: 'last_updated',
    sortDirection: 'desc',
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

    setSort(column) {
        if (this.sortColumn === column) {
            this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
        } else {
            this.sortColumn = column;
            this.sortDirection = 'asc';
        }
        this.render();
    },

    render() {
        let totalMontado = 0;
        let totalDesmontado = 0;
        let totalDiferenca = 0;

        const tbody = document.getElementById('fluxoTableBody');
        let html = '';
        
        // Reset sort icons
        ['last_updated', 'event_name', 'total_montado', 'total_desmontado', 'diferenca'].forEach(col => {
            const el = document.getElementById(`fluxoSortIcon_${col}`);
            if (el) el.innerHTML = '';
        });
        const currentIconEl = document.getElementById(`fluxoSortIcon_${this.sortColumn}`);
        if (currentIconEl) {
            currentIconEl.innerHTML = this.sortDirection === 'asc' ? '▲' : '▼';
        }

        const filterVal = document.getElementById('fluxoFilterDiferenca') ? document.getElementById('fluxoFilterDiferenca').value : 'todos';
        const searchVal = document.getElementById('fluxoFilterSearch') ? document.getElementById('fluxoFilterSearch').value.toLowerCase().trim() : '';
        
        let countAguardando = 0;
        let countZero = 0;
        let countQuebra = 0;
        let countSobra = 0;

        let processedData = this.data.filter(item => {
            if (searchVal && (!item.event_name || !item.event_name.toLowerCase().includes(searchVal))) return false;

            const diff = item.diferenca;
            // Considera aguardando se não finalizou e tem valor montado (independente de já ter alguma desmontagem parcial)
            const isAguardando = !item.is_finalized && item.total_montado > 0;
            
            if (isAguardando) {
                countAguardando++;
            } else {
                if (diff === 0 && item.total_montado > 0) countZero++;
                if (diff < 0) countQuebra++;
                if (diff > 0) countSobra++;
            }

            if (filterVal === 'positivos' && (diff <= 0 || isAguardando)) return false;
            if (filterVal === 'negativos' && (diff >= 0 || isAguardando)) return false;
            if (filterVal === 'zero' && (diff !== 0 || isAguardando)) return false;
            if (filterVal === 'aguardando' && !isAguardando) return false;
            return true;
        });
        
        if (document.getElementById('fluxoCountAguardando')) document.getElementById('fluxoCountAguardando').innerText = countAguardando;
        if (document.getElementById('fluxoCountZero')) document.getElementById('fluxoCountZero').innerText = countZero;
        if (document.getElementById('fluxoCountQuebra')) document.getElementById('fluxoCountQuebra').innerText = countQuebra;
        if (document.getElementById('fluxoCountSobra')) document.getElementById('fluxoCountSobra').innerText = countSobra;

        processedData.sort((a, b) => {
            let valA = a[this.sortColumn];
            let valB = b[this.sortColumn];
            
            if (this.sortColumn === 'event_name') {
                valA = String(valA || '').toLowerCase();
                valB = String(valB || '').toLowerCase();
                if (valA < valB) return this.sortDirection === 'asc' ? -1 : 1;
                if (valA > valB) return this.sortDirection === 'asc' ? 1 : -1;
                return 0;
            } else if (this.sortColumn === 'last_updated') {
                const dateA = new Date(valA || 0).getTime();
                const dateB = new Date(valB || 0).getTime();
                return this.sortDirection === 'asc' ? dateA - dateB : dateB - dateA;
            } else {
                valA = Number(valA) || 0;
                valB = Number(valB) || 0;
                return this.sortDirection === 'asc' ? valA - valB : valB - valA;
            }
        });

        if (processedData.length === 0) {
            html = `<tr><td colspan="6" class="text-center text-muted">Nenhuma movimentação financeira encontrada.</td></tr>`;
        } else {
            const escAttr = (v) => app.escapeHtml(v || '').replace(/"/g, '&quot;');
            processedData.forEach(item => {
                totalMontado += item.total_montado;
                totalDesmontado += item.total_desmontado;
                
                const isAguardando = !item.is_finalized && item.total_montado > 0;
                let diffColor = '';
                let diffHtml = '';

                if (isAguardando) {
                    diffColor = 'color: var(--warning-color)';
                    diffHtml = `⏳ Aguardando`;
                    // Não soma item.diferenca no totalDiferenca porque ainda não sabemos o resultado final
                } else {
                    totalDiferenca += item.diferenca;
                    diffColor = item.diferenca < 0 ? 'color: var(--error-color)' : item.diferenca === 0 ? 'color: var(--success-color)' : 'color: #3498db';
                    const diffIcon = item.diferenca < 0 ? '🔴' : item.diferenca === 0 ? '✅' : '🔵';
                    diffHtml = `${diffIcon} ${this.formatCurrency(item.diferenca)}`;
                }

                // Observação (clicável para edição)
                const obsText = item.observacao ? app.escapeHtml(item.observacao) : 'Adicionar...';
                const obsHtml = `<span style="font-size: 0.85rem; color: var(--text-muted); cursor: pointer; text-decoration: underline dotted; padding: 0.2rem;" data-event-name="${escAttr(item.event_name)}" data-event-id="${escAttr(item.event_id)}" data-obs="${escAttr(item.observacao)}" onclick="fluxo.addObservation(this.dataset.eventName, this.dataset.eventId, this.dataset.obs)" title="Clique para editar">${obsText}</span>`;

                // Justificativas da desmontagem (se houver)
                let justHtml = '';
                if (item.justificativas && item.justificativas.length > 0) {
                    const justItems = item.justificativas.map(j => 
                        `<div style="display: flex; align-items: flex-start; gap: 0.3rem; margin-top: 0.3rem;">
                            <span style="flex-shrink: 0;">⚠️</span>
                            <span style="font-size: 0.8rem; color: var(--error-color); font-weight: 500; word-break: break-word;">${app.escapeHtml(j)}</span>
                        </div>`
                    ).join('');
                    justHtml = `<div style="margin-top: 0.4rem; padding-top: 0.4rem; border-top: 1px dashed var(--border-color);">
                        <span style="font-size: 0.7rem; font-weight: 700; color: var(--error-color); text-transform: uppercase; letter-spacing: 0.5px;">Justificativa Desmontagem</span>
                        ${justItems}
                    </div>`;
                }

                html += `
                    <tr>
                        <td style="white-space: nowrap; font-size: 0.85rem; color: var(--text-muted); text-align: center;">${item.last_updated ? new Date(item.last_updated).toLocaleDateString('pt-BR') : '-'}</td>
                        <td style="word-break: break-word;"><strong>${app.escapeHtml(item.event_name || '')}</strong></td>
                        <td style="text-align: right; color: var(--primary-color); white-space: nowrap;"><strong>${this.formatCurrency(item.total_montado)}</strong></td>
                        <td style="text-align: right; color: var(--success-color); white-space: nowrap;"><strong>${this.formatCurrency(item.total_desmontado)}</strong></td>
                        <td style="text-align: right; font-weight: bold; white-space: nowrap; ${diffColor}">${diffHtml}</td>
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
