window.extrato = {
    data: [],
    fluxoData: [],
    lastRenderedRows: [],
    lastMetrics: null,
    initialized: false,
    currentMonth: '', // YYYY-MM
    sortDir: 'desc',
    expandedFluxo: false,
    editingId: null,
    _loadSeq: 0,
    _saving: false,

    async init() {
        if (!this.initialized) {
            this.initialized = true;
            const today = new Date();
            const year = today.getFullYear();
            const month = String(today.getMonth() + 1).padStart(2, '0');
            this.currentMonth = `${year}-${month}`;
            const monthEl = document.getElementById('extratoFilterMonth');
            if (monthEl && !monthEl.value) {
                monthEl.value = this.currentMonth;
            }
        }
        await this.load();
    },

    shiftMonth(delta) {
        const monthEl = document.getElementById('extratoFilterMonth');
        const baseVal = (monthEl && monthEl.value) || this.currentMonth;
        if (!baseVal) return;

        const [y, m] = baseVal.split('-').map(Number);
        const target = new Date(y, (m - 1) + delta, 1);
        const nextVal = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}`;

        this.currentMonth = nextVal;
        this.expandedFluxo = false;
        if (monthEl) monthEl.value = nextVal;
        this.load();
    },

    toggleSort() {
        this.sortDir = this.sortDir === 'desc' ? 'asc' : 'desc';
        this.render();
    },

    toggleFluxoDetails() {
        this.expandedFluxo = !this.expandedFluxo;
        this.render();
    },

    async load() {
        const monthEl = document.getElementById('extratoFilterMonth');
        const monthVal = monthEl ? monthEl.value : this.currentMonth;
        if (!monthVal) return;

        this.currentMonth = monthVal;
        const [yearStr, monthStr] = monthVal.split('-');
        const year = parseInt(yearStr, 10);
        const month = parseInt(monthStr, 10);

        const paddedMonth = String(month).padStart(2, '0');
        const lastDay = String(new Date(year, month, 0).getDate()).padStart(2, '0');
        const startDate = `${year}-${paddedMonth}-01`;
        const endDate = `${year}-${paddedMonth}-${lastDay}`;

        const dateTypeEl = document.getElementById('extratoFluxoDateType');
        const dateType = (dateTypeEl && dateTypeEl.value) ? dateTypeEl.value : 'evento';

        const seq = ++this._loadSeq;
        const tbody = document.getElementById('extratoTableBody');
        if (tbody && this.data.length === 0 && this.fluxoData.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted" style="padding: 2rem;">Carregando extrato financeiro...</td></tr>';
        }

        try {
            const [fluxoRes, extratoRes] = await Promise.all([
                app.apiRequest(`/api/fluxo?start_date=${startDate}&end_date=${endDate}&date_type=${encodeURIComponent(dateType)}`),
                app.apiRequest(`/api/extrato?start_date=${startDate}&end_date=${endDate}`)
            ]);
            if (seq !== this._loadSeq) return;

            if (fluxoRes.ok) {
                const fJson = await fluxoRes.json();
                this.fluxoData = Array.isArray(fJson) ? fJson : [];
            }
            if (extratoRes.ok) {
                const eJson = await extratoRes.json();
                this.data = Array.isArray(eJson) ? eJson : [];
            }

            this.render();
        } catch (e) {
            if (seq !== this._loadSeq) return;
            console.error('Erro ao carregar dados do extrato', e);
            if (tbody) {
                tbody.innerHTML = '<tr><td colspan="6" class="text-center" style="color: var(--error-color); padding: 1.5rem;">Erro ao carregar dados do Extrato Financeiro.</td></tr>';
            }
        }
    },

    _classifyFluxoItem(item) {
        const montado = parseFloat(item.total_montado) || 0;
        const desmontado = parseFloat(item.total_desmontado) || 0;
        const diff = Math.round((desmontado - montado) * 100) / 100;
        const isSemMontagem = montado === 0 && desmontado > 0;
        const isAguardando = !isSemMontagem && !item.is_finalized && montado > 0;
        return { montado, desmontado, diff, isSemMontagem, isAguardando };
    },

    formatCurrency(value) {
        return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value) || 0);
    },

    render() {
        let saldoFluxo = 0;
        let enviadoFluxo = 0;
        let retornoFluxo = 0;
        let finalizedCount = 0;
        let aguardandoCount = 0;
        let semMontagemCount = 0;

        this.fluxoData.forEach(item => {
            const { montado, desmontado, diff, isSemMontagem, isAguardando } = this._classifyFluxoItem(item);
            enviadoFluxo += montado;
            retornoFluxo += desmontado;

            if (isSemMontagem) {
                semMontagemCount++;
            } else if (isAguardando) {
                aguardandoCount++;
            } else {
                finalizedCount++;
                saldoFluxo += diff;
            }
        });

        saldoFluxo = Math.round(saldoFluxo * 100) / 100;
        enviadoFluxo = Math.round(enviadoFluxo * 100) / 100;
        retornoFluxo = Math.round(retornoFluxo * 100) / 100;

        // Calcular métricas e saldo acumulado cronológico sobre todos os lançamentos do mês
        const chronological = [...this.data].sort((a, b) => {
            const da = String(a.date || '');
            const dbStr = String(b.date || '');
            if (da !== dbStr) return da.localeCompare(dbStr);
            const ca = String(a.created_at || '');
            const cb = String(b.created_at || '');
            if (ca !== cb) return ca.localeCompare(cb);
            return String(a.id || '').localeCompare(String(b.id || ''));
        });

        const runningMap = new Map();
        let runningBalance = saldoFluxo;
        let totalEntradas = 0;
        let totalSaidas = 0;
        let countEntradas = 0;
        let countSaidas = 0;

        chronological.forEach(item => {
            const val = Math.round((parseFloat(item.amount) || 0) * 100) / 100;
            if (item.type === 'entrada') {
                totalEntradas += val;
                countEntradas++;
                runningBalance = Math.round((runningBalance + val) * 100) / 100;
            } else {
                totalSaidas += val;
                countSaidas++;
                runningBalance = Math.round((runningBalance - val) * 100) / 100;
            }
            runningMap.set(item.id, runningBalance);
        });

        totalEntradas = Math.round(totalEntradas * 100) / 100;
        totalSaidas = Math.round(totalSaidas * 100) / 100;
        const saldoFinal = Math.round((saldoFluxo + totalEntradas - totalSaidas) * 100) / 100;

        this.lastMetrics = {
            saldoFluxo,
            enviadoFluxo,
            retornoFluxo,
            totalEntradas,
            totalSaidas,
            saldoFinal,
            finalizedCount,
            aguardandoCount
        };

        // Atualizar Cards KPI
        const elSaldoFluxo = document.getElementById('extratoSaldoFluxo');
        if (elSaldoFluxo) {
            elSaldoFluxo.textContent = (saldoFluxo > 0 ? '+' : '') + this.formatCurrency(saldoFluxo);
            elSaldoFluxo.style.color = saldoFluxo < 0 ? 'var(--error-color)' : (saldoFluxo > 0 ? '#3b82f6' : 'var(--primary)');
        }
        const subFluxo = document.getElementById('extratoSubFluxo');
        if (subFluxo) {
            const parts = [`${finalizedCount} finalizado(s)`];
            if (aguardandoCount > 0) parts.push(`${aguardandoCount} aguardando`);
            if (semMontagemCount > 0) parts.push(`${semMontagemCount} s/ montagem`);
            subFluxo.textContent = parts.join(' • ');
        }

        const elEntradas = document.getElementById('extratoTotalEntradas');
        if (elEntradas) elEntradas.textContent = this.formatCurrency(totalEntradas);
        const subEntradas = document.getElementById('extratoSubEntradas');
        if (subEntradas) subEntradas.textContent = `${countEntradas} lançamento(s)`;

        const elSaidas = document.getElementById('extratoTotalSaidas');
        if (elSaidas) elSaidas.textContent = this.formatCurrency(totalSaidas);
        const subSaidas = document.getElementById('extratoSubSaidas');
        if (subSaidas) subSaidas.textContent = `${countSaidas} lançamento(s)`;

        const saldoFinalEl = document.getElementById('extratoSaldoFinal');
        if (saldoFinalEl) {
            saldoFinalEl.textContent = (saldoFinal > 0 ? '+' : '') + this.formatCurrency(saldoFinal);
        }
        const subSaldoFinal = document.getElementById('extratoSubSaldoFinal');
        if (subSaldoFinal) {
            subSaldoFinal.textContent = `Fluxo + Entradas − Saídas`;
        }

        const cardSaldo = document.getElementById('extratoCardSaldoFinal');
        if (cardSaldo) {
            if (saldoFinal > 0) {
                cardSaldo.style.backgroundColor = 'var(--success-color)';
                cardSaldo.style.color = 'white';
            } else if (saldoFinal < 0) {
                cardSaldo.style.backgroundColor = 'var(--error-color)';
                cardSaldo.style.color = 'white';
            } else {
                cardSaldo.style.backgroundColor = 'var(--bg-tertiary)';
                cardSaldo.style.color = 'var(--text-primary)';
            }
        }

        const sortIcon = document.getElementById('extratoSortIcon_date');
        if (sortIcon) {
            sortIcon.textContent = this.sortDir === 'asc' ? '▲' : '▼';
        }

        const tbody = document.getElementById('extratoTableBody');
        if (!tbody) return;
        tbody.innerHTML = '';

        // Linha mestre do Fluxo Financeiro do mês (clicável para expandir detalhes)
        const monthVal = (document.getElementById('extratoFilterMonth') && document.getElementById('extratoFilterMonth').value) || this.currentMonth;
        const [yearStr, monthStr] = (monthVal || '').split('-');
        const monthNames = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];
        const monthName = monthNames[(parseInt(monthStr, 10) || 1) - 1] || '';

        const trFluxo = document.createElement('tr');
        trFluxo.style.backgroundColor = 'rgba(99, 102, 241, 0.08)';
        trFluxo.style.cursor = 'pointer';
        trFluxo.title = 'Clique para expandir ou recolher os eventos do Fluxo deste mês';
        trFluxo.onclick = () => this.toggleFluxoDetails();

        const fluxoDiffColor = saldoFluxo > 0 ? '#3b82f6' : (saldoFluxo < 0 ? 'var(--error-color)' : 'var(--success-color)');
        const chevron = this.expandedFluxo ? '▼' : '▶';

        trFluxo.innerHTML = `
            <td style="text-align: center; font-weight: bold; color: var(--primary-light); white-space: nowrap;">${chevron} ${app.escapeHtml(monthStr || '')}/${app.escapeHtml(yearStr || '')}</td>
            <td style="font-weight: bold; font-size: 0.93rem;">
                MÊS ${monthName}
                <span style="margin: 0 8px; color: var(--text-muted);">|</span>
                <span style="color: var(--primary);">ENVIADO: ${this.formatCurrency(enviadoFluxo)}</span>
                <span style="margin: 0 8px; color: var(--text-muted);">|</span>
                <span style="color: var(--success-color);">RETORNO: ${this.formatCurrency(retornoFluxo)}</span>
                <div style="font-size: 0.76rem; font-weight: 500; color: var(--text-muted); margin-top: 0.2rem;">
                    ${this.fluxoData.length} evento(s) no período (${finalizedCount} finalizado(s)${aguardandoCount > 0 ? `, ${aguardandoCount} aguardando` : ''}${semMontagemCount > 0 ? `, ${semMontagemCount} sem montagem` : ''}) — clique para ${this.expandedFluxo ? 'ocultar' : 'detalhar'}
                </div>
            </td>
            <td style="text-align: center; font-weight: bold; color: var(--primary-light);">FLUXO</td>
            <td style="text-align: right; font-weight: bold; white-space: nowrap; color: ${fluxoDiffColor};">${saldoFluxo > 0 ? '+' : ''}${this.formatCurrency(saldoFluxo)}</td>
            <td style="text-align: right; font-weight: 600; white-space: nowrap; color: var(--text-secondary);">${saldoFluxo > 0 ? '+' : ''}${this.formatCurrency(saldoFluxo)}</td>
            <td style="text-align: center; color: var(--text-muted); font-size: 0.8rem;">Base</td>
        `;
        tbody.appendChild(trFluxo);

        // Detalhamento expansível dos eventos do Fluxo
        if (this.expandedFluxo) {
            const trDetails = document.createElement('tr');
            trDetails.style.backgroundColor = 'var(--bg-secondary)';
            if (this.fluxoData.length === 0) {
                trDetails.innerHTML = `<td colspan="6" style="padding: 1rem; text-align: center; color: var(--text-muted); font-size: 0.85rem;">Nenhum evento encontrado no Fluxo Financeiro para este mês.</td>`;
            } else {
                const detailRows = this.fluxoData.map(ev => {
                    const { montado, desmontado, diff, isSemMontagem, isAguardando } = this._classifyFluxoItem(ev);
                    let statusBadge = '';
                    if (isSemMontagem) {
                        statusBadge = `<span style="color: var(--warning-color);">⚠️ Sem Montagem (ignorado no saldo)</span>`;
                    } else if (isAguardando) {
                        statusBadge = `<span style="color: var(--warning-color);">⏳ Aguardando desmontagem</span>`;
                    } else if (diff < 0) {
                        statusBadge = `<span style="color: var(--error-color); font-weight: 700;">🔴 ${this.formatCurrency(diff)}</span>`;
                    } else if (diff > 0) {
                        statusBadge = `<span style="color: #3b82f6; font-weight: 700;">🔵 +${this.formatCurrency(diff)}</span>`;
                    } else {
                        statusBadge = `<span style="color: var(--success-color); font-weight: 700;">✅ R$ 0,00</span>`;
                    }
                    const dt = ev.last_updated ? utils.formatDate(ev.last_updated) : '-';
                    return `
                        <tr style="border-bottom: 1px solid var(--border-color);">
                            <td style="padding: 0.45rem 0.6rem; font-size: 0.8rem; color: var(--text-muted); text-align: center; white-space: nowrap;">${dt}</td>
                            <td style="padding: 0.45rem 0.6rem; font-size: 0.84rem;"><strong>${app.escapeHtml(ev.event_name || '')}</strong>${ev.client_name ? ` <span style="color: var(--text-muted); font-size: 0.76rem;">(${app.escapeHtml(ev.client_name)})</span>` : ''}</td>
                            <td style="padding: 0.45rem 0.6rem; font-size: 0.82rem; text-align: right; color: var(--primary); white-space: nowrap;">${this.formatCurrency(montado)}</td>
                            <td style="padding: 0.45rem 0.6rem; font-size: 0.82rem; text-align: right; color: var(--success-color); white-space: nowrap;">${this.formatCurrency(desmontado)}</td>
                            <td style="padding: 0.45rem 0.6rem; font-size: 0.82rem; text-align: right; white-space: nowrap;">${statusBadge}</td>
                        </tr>
                    `;
                }).join('');

                trDetails.innerHTML = `
                    <td colspan="6" style="padding: 0.75rem 1.25rem; border-bottom: 2px solid var(--border-color);">
                        <div style="font-size: 0.78rem; font-weight: 700; text-transform: uppercase; color: var(--text-muted); margin-bottom: 0.5rem;">
                            Composição do Saldo Herdado do Fluxo (${this.fluxoData.length} eventos)
                        </div>
                        <div style="max-height: 280px; overflow-y: auto; border: 1px solid var(--border-color); border-radius: 8px; background: var(--bg-card);">
                            <table style="width: 100%; border-collapse: collapse;">
                                <thead>
                                    <tr style="background: var(--bg-tertiary); font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase;">
                                        <th style="padding: 0.4rem 0.6rem; text-align: center;">Data</th>
                                        <th style="padding: 0.4rem 0.6rem; text-align: left;">Evento</th>
                                        <th style="padding: 0.4rem 0.6rem; text-align: right;">Enviado</th>
                                        <th style="padding: 0.4rem 0.6rem; text-align: right;">Retorno</th>
                                        <th style="padding: 0.4rem 0.6rem; text-align: right;">Diferença</th>
                                    </tr>
                                </thead>
                                <tbody>${detailRows}</tbody>
                            </table>
                        </div>
                    </td>
                `;
            }
            tbody.appendChild(trDetails);
        }

        // Aplicar filtros locais (Tipo e Busca) para exibição da lista
        const filterType = (document.getElementById('extratoFilterType') && document.getElementById('extratoFilterType').value) || 'todos';
        const searchVal = (document.getElementById('extratoFilterSearch') && document.getElementById('extratoFilterSearch').value || '').toLowerCase().trim();

        const orderedList = this.sortDir === 'asc' ? [...chronological] : [...chronological].reverse();
        const filteredList = orderedList.filter(item => {
            if (filterType !== 'todos' && item.type !== filterType) return false;
            if (searchVal) {
                const hay = `${item.description || ''} ${item.created_by || ''}`.toLowerCase();
                if (!hay.includes(searchVal)) return false;
            }
            return true;
        });

        this.lastRenderedRows = filteredList.map(item => ({
            ...item,
            runningBalance: runningMap.get(item.id) ?? saldoFluxo
        }));

        if (filteredList.length === 0) {
            const trEmpty = document.createElement('tr');
            const emptyMsg = this.data.length === 0
                ? 'Nenhum lançamento avulso registrado neste mês.'
                : 'Nenhum lançamento corresponde aos filtros selecionados.';
            trEmpty.innerHTML = `<td colspan="6" class="text-center text-muted" style="padding: 1.5rem;">${emptyMsg}</td>`;
            tbody.appendChild(trEmpty);
            return;
        }

        filteredList.forEach(item => {
            const tr = document.createElement('tr');
            const isEntrada = item.type === 'entrada';
            const typeColor = isEntrada ? 'var(--success-color)' : 'var(--error-color)';
            const typeLabel = isEntrada ? 'Entrada 🔼' : 'Saída 🔽';

            const dateStr = item.date ? utils.formatDate(item.date) : '-';
            const val = parseFloat(item.amount) || 0;
            const valStr = this.formatCurrency(val);
            const runBal = runningMap.get(item.id) ?? saldoFluxo;
            const runColor = runBal > 0 ? 'var(--success-color)' : (runBal < 0 ? 'var(--error-color)' : 'var(--text-secondary)');

            const authorMeta = item.created_by
                ? `<div style="font-size: 0.74rem; color: var(--text-muted); margin-top: 0.15rem;">Por: ${app.escapeHtml(item.created_by)}${item.updated_by ? ` • Editado por: ${app.escapeHtml(item.updated_by)}` : ''}</div>`
                : '';

            tr.innerHTML = `
                <td style="text-align: center; white-space: nowrap;">${app.escapeHtml(dateStr)}</td>
                <td style="word-break: break-word;">
                    <div>${app.escapeHtml(item.description || '-')}</div>
                    ${authorMeta}
                </td>
                <td style="text-align: center; color: ${typeColor}; font-weight: bold; white-space: nowrap;">${typeLabel}</td>
                <td style="text-align: right; font-weight: bold; color: ${typeColor}; white-space: nowrap;">${isEntrada ? '+' : '-'}${valStr}</td>
                <td style="text-align: right; font-weight: 600; color: ${runColor}; white-space: nowrap;">${runBal > 0 ? '+' : ''}${this.formatCurrency(runBal)}</td>
                <td style="text-align: center; white-space: nowrap;">
                    <button class="btn btn-sm btn-secondary" style="margin-right: 0.35rem;" onclick="extrato.openEditModal('${app.escapeHtml(item.id)}')" title="Editar lançamento">✏️</button>
                    <button class="btn btn-sm" style="background: var(--error-color); color: white;" onclick="extrato.delete('${app.escapeHtml(item.id)}')" title="Excluir lançamento">🗑️</button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    },

    openAddModal() {
        this._openModal(null);
    },

    openEditModal(id) {
        const item = this.data.find(x => String(x.id) === String(id));
        if (!item) return;
        this._openModal(item);
    },

    _openModal(item) {
        const existing = document.getElementById('extratoModal');
        if (existing) existing.remove();

        this.editingId = item ? item.id : null;
        const isEdit = !!item;
        const inputStyle = 'width: 100%; padding: 0.75rem; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-input); color: var(--text-primary);';

        const modalHtml = `
            <div id="extratoModal" class="modal active" style="display: flex; position: fixed; z-index: 1000; left: 0; top: 0; width: 100%; height: 100%; overflow: auto; background-color: rgba(0,0,0,0.65); justify-content: center; align-items: center;">
                <div class="modal-content card" style="width: 420px; max-width: 92%; background: var(--bg-card); padding: 1.85rem; border-radius: 12px; border: 1px solid var(--border-color); position: relative;">
                    <span class="close" onclick="document.getElementById('extratoModal').remove()" style="position: absolute; right: 16px; top: 10px; font-size: 24px; cursor: pointer; color: var(--text-muted);">&times;</span>
                    <h3 style="margin-top: 0; margin-bottom: 1.25rem; color: var(--text-primary);">${isEdit ? '✏️ Editar Lançamento' : '➕ Novo Lançamento'}</h3>

                    <div class="input-group" style="margin-bottom: 1rem;">
                        <label style="display: block; margin-bottom: 0.45rem; color: var(--text-secondary);">Tipo</label>
                        <select id="extratoNewType" class="form-control" style="${inputStyle}">
                            <option value="entrada">Entrada (+)</option>
                            <option value="saida">Saída (-)</option>
                        </select>
                    </div>

                    <div class="input-group" style="margin-bottom: 1rem;">
                        <label style="display: block; margin-bottom: 0.45rem; color: var(--text-secondary);">Data</label>
                        <input type="date" id="extratoNewDate" class="form-control" style="${inputStyle}">
                    </div>

                    <div class="input-group" style="margin-bottom: 1rem;">
                        <label style="display: block; margin-bottom: 0.45rem; color: var(--text-secondary);">Descrição</label>
                        <input type="text" id="extratoNewDesc" class="form-control" placeholder="Ex: Reposição de caixa, Compra de material..." style="${inputStyle}">
                    </div>

                    <div class="input-group" id="extratoRecurrenceGroup" style="margin-bottom: 1rem; ${isEdit ? 'display: none;' : ''}">
                        <label style="display: block; margin-bottom: 0.45rem; color: var(--text-secondary);">Recorrência</label>
                        <select id="extratoNewRecurrence" class="form-control" onchange="document.getElementById('extratoInstallmentsWrapper').style.display = this.value === 'mensal' ? 'block' : 'none'" style="${inputStyle}">
                            <option value="unica">Única</option>
                            <option value="mensal">Mensal (Parcelada / Recorrente)</option>
                        </select>
                    </div>

                    <div class="input-group" id="extratoInstallmentsWrapper" style="margin-bottom: 1rem; display: none;">
                        <label style="display: block; margin-bottom: 0.45rem; color: var(--text-secondary);">Quantidade de Meses</label>
                        <input type="number" id="extratoNewInstallments" min="2" max="60" value="2" class="form-control" style="${inputStyle}">
                    </div>

                    <div class="input-group" style="margin-bottom: 1.5rem;">
                        <label style="display: block; margin-bottom: 0.45rem; color: var(--text-secondary);">Valor (R$)</label>
                        <input type="number" id="extratoNewAmount" step="0.01" min="0.01" class="form-control" placeholder="0,00" style="${inputStyle}">
                    </div>

                    <div style="display: flex; gap: 0.75rem; justify-content: flex-end;">
                        <button type="button" class="btn btn-secondary" onclick="document.getElementById('extratoModal').remove()">Cancelar</button>
                        <button type="button" id="extratoSaveBtn" class="btn btn-primary" onclick="extrato.save()">${isEdit ? 'Salvar Alterações' : 'Salvar Lançamento'}</button>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);

        if (isEdit) {
            document.getElementById('extratoNewType').value = item.type || 'entrada';
            document.getElementById('extratoNewDate').value = item.date || '';
            document.getElementById('extratoNewDesc').value = item.description || '';
            document.getElementById('extratoNewAmount').value = parseFloat(item.amount) || '';
        } else {
            const now = new Date();
            const todayMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
            const selectedMonth = (document.getElementById('extratoFilterMonth') && document.getElementById('extratoFilterMonth').value) || this.currentMonth || todayMonth;
            const defaultDate = selectedMonth === todayMonth
                ? `${todayMonth}-${String(now.getDate()).padStart(2, '0')}`
                : `${selectedMonth}-01`;
            document.getElementById('extratoNewDate').value = defaultDate;
        }
    },

    async save() {
        if (this._saving) return;
        const type = document.getElementById('extratoNewType').value;
        const date = document.getElementById('extratoNewDate').value;
        const description = document.getElementById('extratoNewDesc').value.trim();
        const amountRaw = parseFloat(document.getElementById('extratoNewAmount').value);
        const recurrence = document.getElementById('extratoNewRecurrence') ? document.getElementById('extratoNewRecurrence').value : 'unica';
        const installments = document.getElementById('extratoNewInstallments') ? document.getElementById('extratoNewInstallments').value : 1;

        if (!date || !description || !Number.isFinite(amountRaw) || amountRaw <= 0) {
            alert('Preencha data, descrição e um valor maior que zero.');
            return;
        }

        const btn = document.getElementById('extratoSaveBtn');
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Salvando...';
        }

        this._saving = true;
        try {
            const isEdit = !!this.editingId;
            const url = isEdit ? `/api/extrato/${this.editingId}` : '/api/extrato';
            const method = isEdit ? 'PUT' : 'POST';
            const payload = isEdit
                ? { type, date, description, amount: amountRaw }
                : { type, date, description, amount: amountRaw, recurrence, installments };

            const res = await app.apiRequest(url, {
                method,
                body: JSON.stringify(payload)
            });

            if (res.ok) {
                const modal = document.getElementById('extratoModal');
                if (modal) modal.remove();
                this.editingId = null;
                await this.load();
            } else {
                const err = await res.json();
                alert(err.error || 'Erro ao salvar lançamento');
                if (btn) {
                    btn.disabled = false;
                    btn.textContent = isEdit ? 'Salvar Alterações' : 'Salvar Lançamento';
                }
            }
        } catch (e) {
            console.error(e);
            alert('Erro de conexão ao salvar lançamento');
            if (btn) {
                btn.disabled = false;
                btn.textContent = this.editingId ? 'Salvar Alterações' : 'Salvar Lançamento';
            }
        } finally {
            this._saving = false;
        }
    },

    async delete(id) {
        if (!confirm('Deseja realmente excluir este lançamento?')) return;
        try {
            const res = await app.apiRequest(`/api/extrato/${id}`, { method: 'DELETE' });
            if (res.ok) {
                await this.load();
            } else {
                const err = await res.json();
                alert(err.error || 'Erro ao excluir lançamento');
            }
        } catch (e) {
            console.error(e);
            alert('Erro de conexão ao excluir lançamento');
        }
    },

    exportCsv() {
        const monthVal = (document.getElementById('extratoFilterMonth') && document.getElementById('extratoFilterMonth').value) || this.currentMonth || 'mes';
        const metrics = this.lastMetrics || { saldoFluxo: 0, enviadoFluxo: 0, retornoFluxo: 0, totalEntradas: 0, totalSaidas: 0, saldoFinal: 0 };
        const escCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
        const fmtNum = (n) => (Number(n) || 0).toFixed(2).replace('.', ',');

        const lines = [
            ['Data', 'Descricao', 'Tipo', 'Valor (R$)', 'Saldo Acumulado (R$)', 'Autor'].join(';'),
            [
                escCsv(monthVal),
                escCsv(`SALDO HERDADO FLUXO (Enviado: R$ ${fmtNum(metrics.enviadoFluxo)} | Retorno: R$ ${fmtNum(metrics.retornoFluxo)})`),
                escCsv('FLUXO'),
                fmtNum(metrics.saldoFluxo),
                fmtNum(metrics.saldoFluxo),
                escCsv('Sistema')
            ].join(';')
        ];

        (this.lastRenderedRows || []).forEach(item => {
            const isEntrada = item.type === 'entrada';
            const signedVal = (isEntrada ? 1 : -1) * (parseFloat(item.amount) || 0);
            const dateStr = item.date ? utils.formatDate(item.date) : '';
            lines.push([
                escCsv(dateStr),
                escCsv(item.description || ''),
                escCsv(isEntrada ? 'Entrada' : 'Saida'),
                fmtNum(signedVal),
                fmtNum(item.runningBalance),
                escCsv(item.created_by || '')
            ].join(';'));
        });

        lines.push([
            escCsv(monthVal),
            escCsv(`RESUMO FINAL (Entradas: R$ ${fmtNum(metrics.totalEntradas)} | Saidas: R$ ${fmtNum(metrics.totalSaidas)})`),
            escCsv('SALDO FINAL'),
            fmtNum(metrics.saldoFinal),
            fmtNum(metrics.saldoFinal),
            escCsv('')
        ].join(';'));

        const bom = '\uFEFF';
        const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `extrato_financeiro_${monthVal}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }
};
