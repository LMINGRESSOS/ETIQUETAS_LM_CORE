const fluxo = {
    data: [],
    lastFilteredData: [],
    sortColumn: 'last_updated',
    sortDirection: 'desc',
    initialized: false,
    _loadSeq: 0,
    _savedScrollY: null,

    async load() {
        if (!this.initialized) {
            this.init();
            return;
        }
        const seq = ++this._loadSeq;
        const tbody = document.getElementById('fluxoTableBody');
        if (tbody && this.data.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted" style="padding: 2rem;">Carregando movimentações financeiras...</td></tr>`;
        }

        try {
            const params = new URLSearchParams();
            const startDate = document.getElementById('fluxoFilterStartDate');
            const endDate = document.getElementById('fluxoFilterEndDate');
            const dateType = document.getElementById('fluxoFilterDateType');

            if (startDate && startDate.value) params.append('start_date', startDate.value);
            if (endDate && endDate.value) params.append('end_date', endDate.value);
            if (dateType && dateType.value) params.append('date_type', dateType.value);

            const response = await app.apiRequest('/api/fluxo?' + params.toString());
            if (seq !== this._loadSeq) return; // Descartar resposta antiga se o usuário já trocou o filtro

            if (response.ok) {
                const payload = await response.json();
                this.data = Array.isArray(payload) ? payload : [];
                this.render();
                if (typeof this._savedScrollY === 'number') {
                    const targetY = this._savedScrollY;
                    this._savedScrollY = null;
                    requestAnimationFrame(() => window.scrollTo({ top: targetY, behavior: 'auto' }));
                }
            } else {
                console.error('Erro ao carregar dados do fluxo');
                if (tbody) {
                    tbody.innerHTML = `<tr><td colspan="6" class="text-center" style="color: var(--error-color); padding: 1.5rem;">Erro ao carregar dados do Fluxo Financeiro.</td></tr>`;
                }
            }
        } catch (error) {
            if (seq !== this._loadSeq) return;
            console.error('Erro na requisição do fluxo:', error);
            if (tbody) {
                tbody.innerHTML = `<tr><td colspan="6" class="text-center" style="color: var(--error-color); padding: 1.5rem;">Falha de conexão ao carregar o Fluxo Financeiro.</td></tr>`;
            }
        }
    },

    onManualDateChange() {
        const presetEl = document.getElementById('fluxoFilterPreset');
        if (presetEl) {
            presetEl.value = 'personalizado';
        }
        this.load();
    },

    applyPresetFilter() {
        const presetEl = document.getElementById('fluxoFilterPreset');
        const preset = presetEl ? presetEl.value : 'semana_passada';
        const startDateEl = document.getElementById('fluxoFilterStartDate');
        const endDateEl = document.getElementById('fluxoFilterEndDate');

        if (preset === 'personalizado') {
            return;
        }

        const today = new Date();
        const year = today.getFullYear();
        const month = String(today.getMonth() + 1).padStart(2, '0');
        const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

        if (preset === 'todos') {
            startDateEl.value = '';
            endDateEl.value = '';
        } else if (preset === 'mes') {
            startDateEl.value = `${year}-${month}-01`;
            endDateEl.value = `${year}-${month}-${String(new Date(year, today.getMonth() + 1, 0).getDate()).padStart(2, '0')}`;
        } else if (preset === 'mes_passado') {
            const prevMonthDate = new Date(year, today.getMonth() - 1, 1);
            const pYear = prevMonthDate.getFullYear();
            const pMonth = String(prevMonthDate.getMonth() + 1).padStart(2, '0');
            const pLastDay = String(new Date(pYear, prevMonthDate.getMonth() + 1, 0).getDate()).padStart(2, '0');
            startDateEl.value = `${pYear}-${pMonth}-01`;
            endDateEl.value = `${pYear}-${pMonth}-${pLastDay}`;
        } else if (preset === 'semana_atual') {
            const dayOfWeek = today.getDay();
            const jsDay = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
            const firstDayOfWeek = new Date(today);
            firstDayOfWeek.setDate(today.getDate() - jsDay);
            const lastDayOfWeek = new Date(firstDayOfWeek);
            lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 6);

            startDateEl.value = fmt(firstDayOfWeek);
            endDateEl.value = fmt(lastDayOfWeek);
        } else if (preset === 'semana_passada') {
            const dayOfWeek = today.getDay();
            const jsDay = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
            const firstDayOfWeek = new Date(today);
            firstDayOfWeek.setDate(today.getDate() - jsDay - 7);
            const lastDayOfWeek = new Date(firstDayOfWeek);
            lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 6);

            startDateEl.value = fmt(firstDayOfWeek);
            endDateEl.value = fmt(lastDayOfWeek);
        } else if (preset === 'semana') {
            // Semana de quarta a terça (getDay: 0=Dom,1=Seg,2=Ter,3=Qua...)
            const dayOfWeek = today.getDay();
            const diffToWednesday = (dayOfWeek + 7 - 3) % 7;
            const firstDayOfWeek = new Date(today);
            firstDayOfWeek.setDate(today.getDate() - diffToWednesday);
            const lastDayOfWeek = new Date(firstDayOfWeek);
            lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 6);

            startDateEl.value = fmt(firstDayOfWeek);
            endDateEl.value = fmt(lastDayOfWeek);
        }

        this.load();
    },

    init() {
        this.initialized = true;
        this.applyPresetFilter();
    },

    toggleQuickFilter(targetVal) {
        const sel = document.getElementById('fluxoFilterDiferenca');
        if (!sel) return;
        sel.value = (sel.value === targetVal && targetVal !== 'todos') ? 'todos' : targetVal;
        this.render();
    },

    setSort(column) {
        if (this.sortColumn === column) {
            this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
        } else {
            this.sortColumn = column;
            this.sortDirection = column === 'event_name' ? 'asc' : 'desc';
        }
        this.render();
    },

    _classifyItem(item) {
        const montado = parseFloat(item.total_montado) || 0;
        const desmontado = parseFloat(item.total_desmontado) || 0;
        const diff = Math.round((desmontado - montado) * 100) / 100;
        const isSemMontagem = montado === 0 && desmontado > 0;
        const isAguardando = !isSemMontagem && !item.is_finalized && montado > 0;
        let negCategory = null;
        if (!isSemMontagem && !isAguardando && diff < 0) {
            const markedTeam = Boolean(
                item.is_team_payment == 1 ||
                item.is_team_payment === true ||
                (Array.isArray(item.justificativas) && item.justificativas.some(j => /\]\s*Pagamento Equipe\b/.test(String(j))))
            );
            const markedNegClosing = !markedTeam && Boolean(
                item.is_negative_closing == 1 ||
                item.is_negative_closing === true ||
                (Array.isArray(item.justificativas) && item.justificativas.some(j => /\]\s*(?:Pagamento Equipe\s*\+\s*)?Fechamento Negativo\b/.test(String(j))))
            );
            if (markedTeam) negCategory = 'pagamento_equipe';
            else if (markedNegClosing) negCategory = 'fechamento_negativo';
        }
        return { montado, desmontado, diff, isSemMontagem, isAguardando, negCategory };
    },

    render() {
        let totalMontado = 0;
        let totalDesmontado = 0;
        let totalDiferenca = 0;
        let totalEmAbertoMontado = 0;
        let sumQuebras = 0;
        let sumPagEquipe = 0;
        let sumFechNeg = 0;
        let sumSobras = 0;
        let finalizedInView = 0;

        const tbody = document.getElementById('fluxoTableBody');
        if (!tbody) return;
        let html = '';

        // Atualizar ícones de ordenação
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

        let countTodos = 0;
        let countAguardando = 0;
        let countZero = 0;
        let countQuebra = 0;
        let countPagEquipe = 0;
        let countFechNeg = 0;
        let countSobra = 0;
        let countSemMontagem = 0;

        const processedData = this.data.filter(item => {
            const { montado, diff, isSemMontagem, isAguardando, negCategory } = this._classifyItem(item);
            if (searchVal) {
                const catSearchTerms = negCategory === 'pagamento_equipe'
                    ? 'pagamento equipe'
                    : (negCategory === 'fechamento_negativo' ? 'fechamento negativo' : '');
                const haystack = [
                    item.event_name || '',
                    item.client_name || '',
                    item.manager_names || '',
                    item.observacao || '',
                    catSearchTerms,
                    ...(Array.isArray(item.justificativas) ? item.justificativas : [])
                ].join(' ').toLowerCase();
                if (!haystack.includes(searchVal)) return false;
            }

            countTodos++;

            if (isSemMontagem) {
                countSemMontagem++;
            } else if (isAguardando) {
                countAguardando++;
            } else {
                if (diff === 0 && montado > 0) countZero++;
                else if (diff < 0) {
                    countQuebra++;
                    if (negCategory === 'pagamento_equipe') countPagEquipe++;
                    else if (negCategory === 'fechamento_negativo') countFechNeg++;
                } else if (diff > 0) countSobra++;
            }

            if (filterVal === 'positivos' && (diff <= 0 || isAguardando || isSemMontagem)) return false;
            if (filterVal === 'negativos' && (diff >= 0 || isAguardando || isSemMontagem)) return false;
            if (filterVal === 'pagamento_equipe' && negCategory !== 'pagamento_equipe') return false;
            if (filterVal === 'fechamento_negativo' && negCategory !== 'fechamento_negativo') return false;
            if (filterVal === 'zero' && (diff !== 0 || isAguardando || isSemMontagem || montado === 0)) return false;
            if (filterVal === 'aguardando' && !isAguardando) return false;
            if (filterVal === 'sem_montagem' && !isSemMontagem) return false;
            return true;
        });

        // Atualizar contadores e estado visual das pills
        const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.innerText = val; };
        setTxt('fluxoCountTodos', countTodos);
        setTxt('fluxoCountAguardando', countAguardando);
        setTxt('fluxoCountZero', countZero);
        setTxt('fluxoCountQuebra', countQuebra);
        setTxt('fluxoCountPagEquipe', countPagEquipe);
        setTxt('fluxoCountFechNeg', countFechNeg);
        setTxt('fluxoCountSobra', countSobra);
        setTxt('fluxoCountSemMontagem', countSemMontagem);

        const pagEquipePill = document.getElementById('fluxoPill_pagamento_equipe');
        if (pagEquipePill) {
            pagEquipePill.style.display = (countPagEquipe > 0 || filterVal === 'pagamento_equipe') ? 'inline-flex' : 'none';
        }
        const fechNegPill = document.getElementById('fluxoPill_fechamento_negativo');
        if (fechNegPill) {
            fechNegPill.style.display = (countFechNeg > 0 || filterVal === 'fechamento_negativo') ? 'inline-flex' : 'none';
        }
        const semMontagemPill = document.getElementById('fluxoPill_sem_montagem');
        if (semMontagemPill) {
            semMontagemPill.style.display = (countSemMontagem > 0 || filterVal === 'sem_montagem') ? 'inline-flex' : 'none';
        }

        ['todos', 'aguardando', 'positivos', 'zero', 'negativos', 'pagamento_equipe', 'fechamento_negativo', 'sem_montagem'].forEach(key => {
            const pill = document.getElementById(`fluxoPill_${key}`);
            if (!pill) return;
            const active = filterVal === key;
            pill.style.borderColor = active ? 'var(--primary)' : 'var(--border-color)';
            pill.style.boxShadow = active ? '0 0 0 1px var(--primary)' : 'none';
            pill.style.background = active ? 'rgba(99, 102, 241, 0.16)' : 'var(--bg-tertiary)';
        });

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

        this.lastFilteredData = processedData;

        if (processedData.length === 0) {
            html = `<tr><td colspan="6" class="text-center text-muted" style="padding: 2rem;">Nenhuma movimentação financeira encontrada para os filtros selecionados.</td></tr>`;
        } else {
            processedData.forEach(item => {
                const { montado, desmontado, diff, isSemMontagem, isAguardando, negCategory } = this._classifyItem(item);
                totalMontado += montado;
                totalDesmontado += desmontado;

                let diffColor = '';
                let diffHtml = '';

                if (isSemMontagem) {
                    diffColor = 'color: var(--warning-color)';
                    diffHtml = `<span title="Desmontagem sem montagem vinculada neste SSID (não contabilizada como sobra no saldo)">⚠️ Sem Montagem</span>`;
                } else if (isAguardando) {
                    totalEmAbertoMontado += (montado - desmontado);
                    diffColor = 'color: var(--warning-color)';
                    diffHtml = desmontado > 0
                        ? `⏳ Parcial (${this.formatCurrency(desmontado)})`
                        : `⏳ Aguardando`;
                } else {
                    finalizedInView++;
                    totalDiferenca += diff;
                    if (diff < 0) {
                        sumQuebras += diff;
                        if (negCategory === 'pagamento_equipe') sumPagEquipe += diff;
                        else if (negCategory === 'fechamento_negativo') sumFechNeg += diff;
                    }
                    if (diff > 0) sumSobras += diff;
                    diffColor = diff < 0 ? 'color: var(--error-color)' : diff === 0 ? 'color: var(--success-color)' : 'color: #3b82f6';
                    const diffIcon = diff < 0 ? '🔴' : diff === 0 ? '✅' : '🔵';
                    let catBadgeHtml = '';
                    if (negCategory === 'pagamento_equipe') {
                        catBadgeHtml = `<div style="margin-top: 0.2rem;"><span style="font-size: 0.7rem; padding: 0.1rem 0.42rem; border-radius: 4px; background: rgba(59, 130, 246, 0.16); color: #60a5fa; font-weight: 600;">👷 Pag. Equipe</span></div>`;
                    } else if (negCategory === 'fechamento_negativo') {
                        catBadgeHtml = `<div style="margin-top: 0.2rem;"><span style="font-size: 0.7rem; padding: 0.1rem 0.42rem; border-radius: 4px; background: rgba(245, 158, 11, 0.16); color: #f59e0b; font-weight: 600;">📉 Fech. Negativo</span></div>`;
                    }
                    diffHtml = `${diffIcon} ${diff > 0 ? '+' : ''}${this.formatCurrency(diff)}${catBadgeHtml}`;
                }

                // Subtítulo com Parceiro e Gerente(s)
                const metaParts = [];
                if (item.client_name) metaParts.push(`<span style="color: var(--primary-light);">🏢 ${app.escapeHtml(item.client_name)}</span>`);
                if (item.manager_names) metaParts.push(`<span style="color: var(--text-muted);">👤 ${app.escapeHtml(item.manager_names)}</span>`);
                const metaHtml = metaParts.length > 0
                    ? `<div style="font-size: 0.78rem; margin-top: 0.2rem; display: flex; gap: 0.6rem; flex-wrap: wrap;">${metaParts.join('')}</div>`
                    : '';

                // Observação (abre modal dedicado)
                const hasObs = !!(item.observacao && String(item.observacao).trim());
                const obsText = hasObs ? app.escapeHtml(item.observacao) : '+ Adicionar nota';
                const obsStyle = hasObs
                    ? 'font-size: 0.85rem; color: var(--text-primary); background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 6px; padding: 0.3rem 0.55rem; cursor: pointer; display: inline-block;'
                    : 'font-size: 0.8rem; color: var(--text-muted); cursor: pointer; text-decoration: underline dotted; padding: 0.2rem;';
                const obsHtml = `<span data-fluxo-obs="1" style="${obsStyle}" data-event-name="${app.escapeHtml(item.event_name || '')}" data-event-id="${app.escapeHtml(item.event_id || '')}" data-obs="${app.escapeHtml(item.observacao || '')}" onclick="event.stopPropagation(); fluxo.openObservationModal(this.dataset.eventName, this.dataset.eventId, this.dataset.obs)" title="Clique para editar observação">${hasObs ? '📝 ' : ''}${obsText}</span>`;

                // Justificativas da desmontagem (se houver)
                let justHtml = '';
                if (item.justificativas && item.justificativas.length > 0) {
                    const justItems = item.justificativas.map(j =>
                        `<div style="display: flex; align-items: flex-start; gap: 0.3rem; margin-top: 0.3rem; text-align: left;">
                            <span style="flex-shrink: 0;">⚠️</span>
                            <span style="font-size: 0.78rem; color: var(--error-color); font-weight: 500; word-break: break-word;">${app.escapeHtml(j)}</span>
                        </div>`
                    ).join('');
                    justHtml = `<div style="margin-top: 0.4rem; padding-top: 0.4rem; border-top: 1px dashed var(--border-color); text-align: left;">
                        <span style="font-size: 0.68rem; font-weight: 700; color: var(--error-color); text-transform: uppercase; letter-spacing: 0.5px;">Justificativa Desmontagem</span>
                        ${justItems}
                    </div>`;
                }

                const dateDisplay = item.last_updated ? utils.formatDate(item.last_updated) : '-';

                html += `
                    <tr style="cursor: pointer; transition: background-color 0.15s;" onmouseover="this.style.backgroundColor='rgba(99, 102, 241, 0.08)'" onmouseout="this.style.backgroundColor=''" data-event-name="${app.escapeHtml(item.event_name || '')}" data-event-id="${app.escapeHtml(item.event_id || '')}" onclick="fluxo.openEventDisassembly(event, this.dataset.eventName, this.dataset.eventId)" title="Clique para abrir a desmontagem deste evento">
                        <td style="white-space: nowrap; font-size: 0.85rem; color: var(--text-muted); text-align: center;">${dateDisplay}</td>
                        <td style="word-break: break-word;">
                            <strong style="color: var(--text-primary);">${app.escapeHtml(item.event_name || '')}</strong>
                            ${metaHtml}
                        </td>
                        <td style="text-align: right; color: var(--primary); white-space: nowrap;"><strong>${this.formatCurrency(montado)}</strong></td>
                        <td style="text-align: right; color: var(--success-color); white-space: nowrap;"><strong>${this.formatCurrency(desmontado)}</strong></td>
                        <td style="text-align: right; font-weight: bold; white-space: nowrap; ${diffColor}">${diffHtml}</td>
                        <td style="text-align: center; word-break: break-word; max-width: 300px;">${obsHtml}${justHtml}</td>
                    </tr>
                `;
            });
        }

        tbody.innerHTML = html;

        totalMontado = Math.round(totalMontado * 100) / 100;
        totalDesmontado = Math.round(totalDesmontado * 100) / 100;
        totalDiferenca = Math.round(totalDiferenca * 100) / 100;

        // Atualizar cards
        document.getElementById('fluxoTotalMontado').textContent = this.formatCurrency(totalMontado);
        document.getElementById('fluxoTotalDesmontado').textContent = this.formatCurrency(totalDesmontado);
        document.getElementById('fluxoTotalSaldo').textContent = (totalDiferenca > 0 ? '+' : '') + this.formatCurrency(totalDiferenca);

        const subMontado = document.getElementById('fluxoSubMontado');
        if (subMontado) {
            subMontado.textContent = totalEmAbertoMontado > 0
                ? `${processedData.length} evento(s) • Em aberto: ${this.formatCurrency(totalEmAbertoMontado)}`
                : `${processedData.length} evento(s) listado(s)`;
        }
        const subDesmontado = document.getElementById('fluxoSubDesmontado');
        if (subDesmontado) {
            subDesmontado.textContent = `${finalizedInView} finalizado(s)${countAguardando > 0 && filterVal === 'todos' ? ` • ${countAguardando} aguardando` : ''}`;
        }
        const subSaldo = document.getElementById('fluxoSubSaldo');
        if (subSaldo) {
            if (finalizedInView === 0) {
                subSaldo.textContent = 'Nenhum evento finalizado na visão';
            } else {
                const catParts = [];
                if (sumPagEquipe < 0) catParts.push(`👷 Equipe: ${this.formatCurrency(sumPagEquipe)}`);
                if (sumFechNeg < 0) catParts.push(`📉 Fech. Neg.: ${this.formatCurrency(sumFechNeg)}`);
                const catSuffix = catParts.length > 0 ? ` (${catParts.join(' • ')})` : '';
                subSaldo.textContent = `Quebras: ${this.formatCurrency(sumQuebras)}${catSuffix} • Sobras: +${this.formatCurrency(sumSobras)}`;
            }
        }

        // Atualizar cor do card de diferença geral
        const cardSaldo = document.getElementById('fluxoCardSaldo');
        if (cardSaldo) {
            cardSaldo.style.color = 'white';
            if (finalizedInView === 0) {
                cardSaldo.style.background = 'var(--bg-tertiary)';
                cardSaldo.style.color = 'var(--text-primary)';
            } else if (totalDiferenca < 0) {
                cardSaldo.style.background = 'var(--error-color)';
            } else if (totalDiferenca === 0) {
                cardSaldo.style.background = 'var(--success-color)';
            } else {
                cardSaldo.style.background = '#3b82f6';
            }
        }
    },

    formatCurrency(value) {
        return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value) || 0);
    },

    openEventDisassembly(event, eventName, eventId) {
        if (event && event.target && event.target.closest && event.target.closest('[data-fluxo-obs]')) {
            return;
        }
        const sel = window.getSelection ? window.getSelection() : null;
        if (sel && String(sel.toString()).trim().length > 0) return;

        this._savedScrollY = typeof window.scrollY === 'number' ? window.scrollY : 0;
        if (typeof desmontagem !== 'undefined' && typeof desmontagem.openFromFluxo === 'function') {
            desmontagem.openFromFluxo(eventName || '', eventId || '');
        }
    },

    openObservationModal(eventName, eventId, currentObs) {
        const existing = document.getElementById('fluxoObsModal');
        if (existing) existing.remove();

        const modalHtml = `
            <div id="fluxoObsModal" class="modal active" style="display: flex; position: fixed; z-index: 1000; left: 0; top: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.65); justify-content: center; align-items: center;">
                <div class="modal-content card" style="width: 440px; max-width: 92%; background: var(--bg-card); padding: 1.75rem; border-radius: 12px; border: 1px solid var(--border-color); position: relative;">
                    <span onclick="document.getElementById('fluxoObsModal').remove()" style="position: absolute; right: 16px; top: 12px; font-size: 22px; cursor: pointer; color: var(--text-muted);">&times;</span>
                    <h3 style="margin: 0 0 0.4rem 0; color: var(--text-primary);">📝 Observação do Evento</h3>
                    <div style="font-size: 0.85rem; color: var(--primary-light); font-weight: 600; margin-bottom: 1rem;">${app.escapeHtml(eventName || '')}</div>
                    <div class="input-group" style="margin-bottom: 1.25rem;">
                        <label style="display: block; margin-bottom: 0.4rem; color: var(--text-secondary);">Observação financeira / conferência</label>
                        <textarea id="fluxoObsTextarea" rows="4" class="form-control" placeholder="Digite uma observação (deixe em branco para remover)..." style="width: 100%; padding: 0.75rem; border-radius: 8px; border: 1px solid var(--border-color); background: var(--bg-input); color: var(--text-primary); resize: vertical;"></textarea>
                    </div>
                    <div style="display: flex; gap: 0.75rem; justify-content: flex-end;">
                        <button type="button" class="btn btn-secondary" onclick="document.getElementById('fluxoObsModal').remove()">Cancelar</button>
                        <button type="button" id="fluxoObsSaveBtn" class="btn btn-primary">Salvar Observação</button>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        const ta = document.getElementById('fluxoObsTextarea');
        if (ta) {
            ta.value = currentObs || '';
            ta.focus();
        }
        const saveBtn = document.getElementById('fluxoObsSaveBtn');
        if (saveBtn) {
            saveBtn.onclick = () => this.saveObservation(eventName, eventId);
        }
    },

    async saveObservation(eventName, eventId) {
        const ta = document.getElementById('fluxoObsTextarea');
        const btn = document.getElementById('fluxoObsSaveBtn');
        const obs = ta ? ta.value.trim() : '';

        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Salvando...';
        }
        try {
            const response = await app.apiRequest('/api/fluxo/observacao', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ event_name: eventName, event_id: eventId || null, observation: obs })
            });

            if (response.ok) {
                const modal = document.getElementById('fluxoObsModal');
                if (modal) modal.remove();
                await this.load();
            } else {
                alert('Erro ao salvar observação');
                if (btn) { btn.disabled = false; btn.textContent = 'Salvar Observação'; }
            }
        } catch (error) {
            console.error('Erro ao enviar observação:', error);
            alert('Falha ao salvar observação');
            if (btn) { btn.disabled = false; btn.textContent = 'Salvar Observação'; }
        }
    },

    // Compatibilidade caso algum código externo chame addObservation
    addObservation(eventName, eventId, currentObs) {
        this.openObservationModal(eventName, eventId, currentObs);
    },

    exportCsv() {
        const rows = this.lastFilteredData || [];
        if (rows.length === 0) {
            alert('Não há registros na visão atual para exportar.');
            return;
        }
        const escCsv = (val) => {
            const s = String(val ?? '').replace(/"/g, '""');
            return `"${s}"`;
        };
        const header = ['Data', 'Evento', 'Parceiro', 'Gerentes', 'Montado (R$)', 'Desmontado (R$)', 'Diferenca (R$)', 'Status', 'Observacao', 'Justificativas'];
        const lines = [header.join(';')];

        rows.forEach(item => {
            const { montado, desmontado, diff, isSemMontagem, isAguardando } = this._classifyItem(item);
            const statusStr = isSemMontagem ? 'Sem Montagem' : (isAguardando ? 'Aguardando' : (diff < 0 ? 'Quebra' : (diff > 0 ? 'Sobra' : 'Zerado')));
            const dateStr = item.last_updated ? utils.formatDate(item.last_updated) : '';
            const justStr = Array.isArray(item.justificativas) ? item.justificativas.join(' | ') : '';
            lines.push([
                escCsv(dateStr),
                escCsv(item.event_name || ''),
                escCsv(item.client_name || ''),
                escCsv(item.manager_names || ''),
                montado.toFixed(2).replace('.', ','),
                desmontado.toFixed(2).replace('.', ','),
                (isAguardando || isSemMontagem) ? '0,00' : diff.toFixed(2).replace('.', ','),
                escCsv(statusStr),
                escCsv(item.observacao || ''),
                escCsv(justStr)
            ].join(';'));
        });

        const bom = '\uFEFF';
        const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const start = (document.getElementById('fluxoFilterStartDate') && document.getElementById('fluxoFilterStartDate').value) || 'todos';
        const end = (document.getElementById('fluxoFilterEndDate') && document.getElementById('fluxoFilterEndDate').value) || '';
        a.href = url;
        a.download = `fluxo_financeiro_${start}${end ? '_a_' + end : ''}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }
};
