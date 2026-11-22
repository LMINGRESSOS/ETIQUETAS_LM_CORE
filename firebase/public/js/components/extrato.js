window.extrato = {
    data: [],
    fluxoData: [],
    recurrences: [],
    pendingLaunches: [],
    serverToday: '',
    lastRenderedRows: [],
    lastMetrics: null,
    initialized: false,
    periodMode: 'mes', // 'mes' | 'este_ano' | 'todos'
    currentMonth: '', // YYYY-MM
    sortDir: 'desc',
    expandedFluxoMonths: new Set(),
    editingId: null,
    editingRecurrenceId: null,
    _loadSeq: 0,
    _saving: false,
    _respondingKey: null,
    _alertInterval: null,
    _appWasVisible: false,
    _lastPromptAt: 0,

    MONTH_NAMES: [
        'JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO',
        'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'
    ],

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
        this._syncPeriodControls();
        await this.load({ promptDue: true });
    },

    _syncPeriodControls() {
        const periodSel = document.getElementById('extratoFilterPeriod');
        if (periodSel && periodSel.value !== this.periodMode) {
            periodSel.value = this.periodMode;
        }
        const monthGroup = document.getElementById('extratoMonthPickerGroup');
        if (monthGroup) {
            monthGroup.style.display = this.periodMode === 'mes' ? 'flex' : 'none';
        }
    },

    onPeriodModeChange() {
        const periodSel = document.getElementById('extratoFilterPeriod');
        this.periodMode = (periodSel && periodSel.value) ? periodSel.value : 'mes';
        this.expandedFluxoMonths.clear();
        this._syncPeriodControls();
        this.load();
    },

    onMonthInputChange() {
        const monthEl = document.getElementById('extratoFilterMonth');
        if (monthEl && monthEl.value) {
            this.currentMonth = monthEl.value;
        }
        this.periodMode = 'mes';
        this.expandedFluxoMonths.clear();
        this._syncPeriodControls();
        this.load();
    },

    shiftMonth(delta) {
        const monthEl = document.getElementById('extratoFilterMonth');
        const baseVal = (monthEl && monthEl.value) || this.currentMonth;
        if (!baseVal) return;

        const [y, m] = baseVal.split('-').map(Number);
        const target = new Date(y, (m - 1) + delta, 1);
        const nextVal = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}`;

        this.periodMode = 'mes';
        this.currentMonth = nextVal;
        this.expandedFluxoMonths.clear();
        if (monthEl) monthEl.value = nextVal;
        this._syncPeriodControls();
        this.load();
    },

    toggleSort() {
        this.sortDir = this.sortDir === 'desc' ? 'asc' : 'desc';
        this.render();
    },

    toggleFluxoDetails(monthKey) {
        const key = monthKey || this.currentMonth || 'default';
        if (this.expandedFluxoMonths.has(key)) {
            this.expandedFluxoMonths.delete(key);
        } else {
            this.expandedFluxoMonths.add(key);
        }
        this.render();
    },

    async load(opts = {}) {
        const dateTypeEl = document.getElementById('extratoFluxoDateType');
        const dateType = (dateTypeEl && dateTypeEl.value) ? dateTypeEl.value : 'evento';

        let fluxoUrl = '';
        let extratoUrl = '';

        if (this.periodMode === 'todos') {
            fluxoUrl = `/api/fluxo?date_type=${encodeURIComponent(dateType)}`;
            extratoUrl = '/api/extrato';
        } else if (this.periodMode === 'este_ano') {
            const year = new Date().getFullYear();
            const startDate = `${year}-01-01`;
            const endDate = `${year}-12-31`;
            fluxoUrl = `/api/fluxo?start_date=${startDate}&end_date=${endDate}&date_type=${encodeURIComponent(dateType)}`;
            extratoUrl = `/api/extrato?start_date=${startDate}&end_date=${endDate}`;
        } else {
            const monthEl = document.getElementById('extratoFilterMonth');
            const monthVal = (monthEl && monthEl.value) || this.currentMonth;
            if (!monthVal) return;

            this.currentMonth = monthVal;
            const [yearStr, monthStr] = monthVal.split('-');
            const year = parseInt(yearStr, 10);
            const month = parseInt(monthStr, 10);
            const paddedMonth = String(month).padStart(2, '0');
            const lastDay = String(new Date(year, month, 0).getDate()).padStart(2, '0');
            const startDate = `${year}-${paddedMonth}-01`;
            const endDate = `${year}-${paddedMonth}-${lastDay}`;

            fluxoUrl = `/api/fluxo?start_date=${startDate}&end_date=${endDate}&date_type=${encodeURIComponent(dateType)}`;
            extratoUrl = `/api/extrato?start_date=${startDate}&end_date=${endDate}`;
        }

        const seq = ++this._loadSeq;
        const tbody = document.getElementById('extratoTableBody');
        if (tbody && this.data.length === 0 && this.fluxoData.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted" style="padding: 2rem;">Carregando extrato financeiro...</td></tr>';
        }

        try {
            const [fluxoRes, extratoRes, recRes] = await Promise.all([
                app.apiRequest(fluxoUrl),
                app.apiRequest(extratoUrl),
                app.apiRequest('/api/extrato/recorrencias')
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
            if (recRes.ok) {
                const rJson = await recRes.json();
                this.recurrences = Array.isArray(rJson.items) ? rJson.items : [];
                this.pendingLaunches = Array.isArray(rJson.pending_launches) ? rJson.pending_launches : [];
                this.serverToday = rJson.today || '';
            }

            this.render();
            this._syncDueIndicators();

            if (opts.promptDue) {
                const dueItems = this._getDueItems();
                if (dueItems.length > 0) {
                    this.showDueNotificationModal();
                }
            }
        } catch (e) {
            if (seq !== this._loadSeq) return;
            console.error('Erro ao carregar dados do extrato', e);
            if (tbody) {
                tbody.innerHTML = '<tr><td colspan="6" class="text-center" style="color: var(--error-color); padding: 1.5rem;">Erro ao carregar dados do Extrato Financeiro.</td></tr>';
            }
        }
    },

    // Retorna TODOS os vencimentos atingidos (tanto recorrências fixas quanto saídas avulsas/parceladas pendentes)
    _getDueItems() {
        const dueFixed = (this.recurrences || [])
            .filter(r => r && r.is_due)
            .map(r => ({ ...r, source_kind: 'fixa' }));
        const dueLaunches = (this.pendingLaunches || [])
            .filter(tx => tx && tx.is_due)
            .map(tx => ({ ...tx, source_kind: 'lancamento', next_due_date: tx.date }));

        const combined = [...dueFixed, ...dueLaunches];
        combined.sort((a, b) => {
            const da = String(a.next_due_date || '');
            const dbStr = String(b.next_due_date || '');
            if (da !== dbStr) return da.localeCompare(dbStr);
            return (Number(a.id) || 0) - (Number(b.id) || 0);
        });
        return combined;
    },

    _getFluxoMonthKey(item) {
        const raw = item.last_updated || '';
        if (!raw) return this.currentMonth || 'sem-data';
        if (/^\d{4}-\d{2}$/.test(raw)) return raw;
        if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw.slice(0, 7);
        const d = new Date(raw);
        if (!isNaN(d.getTime())) {
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        }
        return String(raw).slice(0, 7) || 'sem-data';
    },

    // ==========================================
    // MONITOR GLOBAL DE VENCIMENTOS (TODAS AS SAÍDAS + RECORRÊNCIAS FIXAS)
    // ==========================================

    async checkPendingRecurrences(openModalIfDue = true) {
        if (typeof app === 'undefined' || !app.token) return;
        try {
            const res = await app.apiRequest('/api/extrato/recorrencias');
            if (!res.ok) return;
            const payload = await res.json();
            this.recurrences = Array.isArray(payload.items) ? payload.items : [];
            this.pendingLaunches = Array.isArray(payload.pending_launches) ? payload.pending_launches : [];
            this.serverToday = payload.today || '';

            this._syncDueIndicators();

            const dueItems = this._getDueItems();
            if (dueItems.length > 0 && openModalIfDue) {
                this.showDueNotificationModal();
            }
        } catch (e) {
            console.error('[Extrato Notificações] Erro ao verificar vencimentos:', e);
        }
    },

    _syncDueIndicators() {
        const dueItems = this._getDueItems();
        const dueFixedCount = (this.recurrences || []).filter(r => r && r.is_due).length;
        const totalFixed = (this.recurrences || []).length;

        // 1. Badge no botão "Recorrências Fixas"
        const badgeEl = document.getElementById('extratoFixedCountBadge');
        if (badgeEl) {
            if (dueFixedCount > 0) {
                badgeEl.style.display = 'inline-block';
                badgeEl.style.background = 'var(--error-color)';
                badgeEl.style.color = '#fff';
                badgeEl.textContent = `${dueFixedCount} vencida(s)`;
            } else if (totalFixed > 0) {
                badgeEl.style.display = 'inline-block';
                badgeEl.style.background = 'var(--bg-tertiary)';
                badgeEl.style.color = 'var(--text-primary)';
                badgeEl.textContent = String(totalFixed);
            } else {
                badgeEl.style.display = 'none';
            }
        }

        // 2. Banner de alerta dentro da aba Extrato Financeiro (cobre fixas + saídas avulsas/parceladas)
        const bannerEl = document.getElementById('extratoPendingBanner');
        if (bannerEl) {
            if (dueItems.length === 0) {
                bannerEl.style.display = 'none';
                bannerEl.innerHTML = '';
            } else {
                bannerEl.style.display = 'block';
                const rowsHtml = dueItems.map(item => {
                    const isFixa = item.source_kind === 'fixa';
                    const isSaida = item.type !== 'entrada';
                    const isBankDeposit = isSaida && Boolean(Number(item.is_bank_deposit));
                    const bankBadge = isBankDeposit
                        ? ` <span style="font-size: 0.7rem; padding: 0.1rem 0.42rem; border-radius: 4px; background: rgba(59, 130, 246, 0.16); color: #60a5fa; font-weight: 600;">🏦 Depósito Bancário</span>`
                        : '';
                    const originTag = isFixa ? '🔁 Recorrência Fixa' : '📤 Saída Programada';
                    const questionText = isSaida ? 'Houve a retirada?' : 'Houve a entrada?';
                    const dateFormatted = item.next_due_date ? utils.formatDate(item.next_due_date) : '-';
                    const valColor = isSaida ? 'var(--error-color)' : 'var(--success-color)';
                    return `
                        <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap; padding: 0.75rem 1rem; background: var(--bg-card); border: 1px solid var(--border-color); border-left: 4px solid ${valColor}; border-radius: 8px; margin-top: 0.6rem;">
                            <div>
                                <div style="font-weight: 700; color: var(--text-primary);">
                                    ${app.escapeHtml(item.description || '')}${bankBadge}
                                    <span style="margin-left: 0.5rem; color: ${valColor};">${isSaida ? '-' : '+'}${this.formatCurrency(item.amount)}</span>
                                </div>
                                <div style="font-size: 0.8rem; color: var(--text-muted); margin-top: 0.18rem;">
                                    <span>${originTag}</span> • Data: <strong>${app.escapeHtml(dateFormatted)}</strong> • <strong style="color: var(--warning-color);">${questionText}</strong>
                                </div>
                            </div>
                            <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
                                <button type="button" class="btn btn-sm" style="background: var(--success-color); color: #fff; font-weight: 600;" onclick="extrato.respondPendingItem('${item.source_kind}', '${app.escapeHtml(String(item.id))}', 'confirm', '${app.escapeHtml(item.next_due_date || '')}')">✅ Confirmar</button>
                                <button type="button" class="btn btn-sm" style="background: var(--error-color); color: #fff; font-weight: 600;" onclick="extrato.respondPendingItem('${item.source_kind}', '${app.escapeHtml(String(item.id))}', 'deny', '${app.escapeHtml(item.next_due_date || '')}')">❌ Negar</button>
                            </div>
                        </div>
                    `;
                }).join('');

                bannerEl.innerHTML = `
                    <div style="background: rgba(245, 158, 11, 0.12); border: 1px solid var(--warning-color); border-radius: 10px; padding: 1rem 1.25rem;">
                        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem;">
                            <div style="font-weight: 700; color: var(--warning-color); font-size: 0.96rem;">
                                🔔 ${dueItems.length} saída(s)/vencimento(s) aguardando confirmação ou negativa
                            </div>
                            <button type="button" class="btn btn-sm btn-secondary" onclick="extrato.showDueNotificationModal()">Abrir Notificação</button>
                        </div>
                        ${rowsHtml}
                    </div>
                `;
            }
        }

        // 3. Pílula flutuante global (visível em qualquer aba até confirmar ou negar)
        let pill = document.getElementById('extratoFloatingAlertPill');
        if (dueItems.length === 0) {
            if (pill) pill.remove();
            const dueModal = document.getElementById('extratoDueNotificationModal');
            if (dueModal) dueModal.remove();
        } else {
            const appView = document.getElementById('appView');
            const appVisible = appView && !appView.classList.contains('hidden');
            if (!appVisible) {
                if (pill) pill.remove();
                return;
            }
            if (!pill) {
                pill = document.createElement('div');
                pill.id = 'extratoFloatingAlertPill';
                pill.style.cssText = 'position: fixed; bottom: 20px; right: 20px; z-index: 950; background: var(--bg-card); color: var(--text-primary); border: 2px solid var(--warning-color); border-radius: 999px; padding: 0.65rem 1.1rem; box-shadow: 0 8px 24px rgba(0,0,0,0.45); cursor: pointer; display: flex; align-items: center; gap: 0.55rem; font-size: 0.88rem; font-weight: 600;';
                pill.onclick = () => this.showDueNotificationModal();
                document.body.appendChild(pill);
            }
            pill.innerHTML = `<span style="font-size: 1.05rem;">🔔</span> <span>${dueItems.length} saída(s) na data de vencimento — <strong style="color: var(--warning-color); text-decoration: underline;">Confirmar ou Negar</strong></span>`;
        }
    },

    showDueNotificationModal() {
        const dueItems = this._getDueItems();
        const existing = document.getElementById('extratoDueNotificationModal');
        if (dueItems.length === 0) {
            if (existing) existing.remove();
            return;
        }

        this._lastPromptAt = Date.now();
        if (existing) existing.remove();

        const itemsHtml = dueItems.map(item => {
            const isFixa = item.source_kind === 'fixa';
            const isSaida = item.type !== 'entrada';
            const isBankDeposit = isSaida && Boolean(Number(item.is_bank_deposit));
            const bankBadge = isBankDeposit
                ? `<span style="display: inline-block; font-size: 0.72rem; font-weight: 700; padding: 0.18rem 0.5rem; border-radius: 4px; background: rgba(59, 130, 246, 0.16); color: #60a5fa; margin-bottom: 0.35rem; margin-left: 0.35rem;">🏦 Depósito Bancário</span>`
                : '';
            const badgeBg = isSaida ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)';
            const badgeColor = isSaida ? 'var(--error-color)' : 'var(--success-color)';
            const kindLabel = isFixa
                ? (isSaida ? '🔁 Recorrência Fixa • Saída' : '🔁 Recorrência Fixa • Entrada')
                : '📤 Saída / Retirada';
            const dateFormatted = item.next_due_date ? utils.formatDate(item.next_due_date) : '-';
            const isToday = this.serverToday && item.next_due_date === this.serverToday;
            const dueTag = isToday
                ? '<span style="color: var(--warning-color); font-weight: 700;">Data: HOJE</span>'
                : `<span style="color: var(--error-color); font-weight: 700;">Vencimento: ${app.escapeHtml(dateFormatted)}</span>`;
            const question = isSaida
                ? 'Houve a retirada referente a esta saída?'
                : 'Houve a entrada referente a este vencimento?';
            const confirmLabel = isSaida ? '✅ Sim, houve a retirada' : '✅ Sim, houve a entrada';
            const denyLabel = isSaida ? '❌ Não houve retirada (Negar)' : '❌ Não houve entrada (Negar)';

            return `
                <div style="background: var(--bg-secondary); border: 1px solid var(--border-color); border-left: 4px solid ${badgeColor}; border-radius: 10px; padding: 1rem; margin-bottom: 0.85rem;">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; flex-wrap: wrap;">
                        <div>
                            <span style="display: inline-block; font-size: 0.72rem; font-weight: 700; text-transform: uppercase; padding: 0.18rem 0.5rem; border-radius: 4px; background: ${badgeBg}; color: ${badgeColor}; margin-bottom: 0.35rem;">${kindLabel}</span>${bankBadge}
                            <div style="font-size: 1.02rem; font-weight: 700; color: var(--text-primary);">${app.escapeHtml(item.description || '')}</div>
                        </div>
                        <div style="text-align: right;">
                            <div style="font-size: 1.15rem; font-weight: 800; color: ${badgeColor};">${isSaida ? '-' : '+'}${this.formatCurrency(item.amount)}</div>
                            <div style="font-size: 0.78rem; margin-top: 0.15rem;">${dueTag}${isToday ? ` (${app.escapeHtml(dateFormatted)})` : ''}</div>
                        </div>
                    </div>
                    <div style="margin-top: 0.75rem; padding-top: 0.65rem; border-top: 1px dashed var(--border-color); display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap;">
                        <span style="font-size: 0.88rem; font-weight: 600; color: var(--text-secondary);">${question}</span>
                        <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
                            <button type="button" class="btn btn-sm" style="background: var(--success-color); color: #fff; font-weight: 600; padding: 0.45rem 0.85rem;" onclick="extrato.respondPendingItem('${item.source_kind}', '${app.escapeHtml(String(item.id))}', 'confirm', '${app.escapeHtml(item.next_due_date || '')}')">${confirmLabel}</button>
                            <button type="button" class="btn btn-sm" style="background: var(--error-color); color: #fff; font-weight: 600; padding: 0.45rem 0.85rem;" onclick="extrato.respondPendingItem('${item.source_kind}', '${app.escapeHtml(String(item.id))}', 'deny', '${app.escapeHtml(item.next_due_date || '')}')">${denyLabel}</button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        const modalHtml = `
            <div id="extratoDueNotificationModal" class="modal active" style="display: flex; position: fixed; z-index: 1050; left: 0; top: 0; width: 100%; height: 100%; overflow: auto; background-color: rgba(0,0,0,0.68); justify-content: center; align-items: center;">
                <div class="modal-content card" style="width: 560px; max-width: 94%; max-height: 88vh; display: flex; flex-direction: column; background: var(--bg-card); padding: 1.75rem; border-radius: 12px; border: 1px solid var(--warning-color); position: relative; box-shadow: 0 16px 48px rgba(0,0,0,0.5);">
                    <span onclick="document.getElementById('extratoDueNotificationModal').remove()" style="position: absolute; right: 16px; top: 12px; font-size: 24px; cursor: pointer; color: var(--text-muted);" title="Lembrar depois">&times;</span>
                    <h3 style="margin: 0 0 0.35rem 0; color: var(--warning-color); display: flex; align-items: center; gap: 0.5rem;">🔔 Confirmação de Saída / Vencimento</h3>
                    <p style="margin: 0 0 1rem 0; font-size: 0.88rem; color: var(--text-secondary);">
                        Chegou a data da(s) saída(s) abaixo. Confirme caso a retirada tenha ocorrido para efetivar no Extrato Financeiro, ou negue caso não tenha ocorrido:
                    </p>
                    <div style="overflow-y: auto; flex: 1; padding-right: 0.2rem;">
                        ${itemsHtml}
                    </div>
                    <div style="margin-top: 0.75rem; padding-top: 0.75rem; border-top: 1px solid var(--border-color); display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap;">
                        <span style="font-size: 0.78rem; color: var(--text-muted);">Enquanto não confirmar ou negar, o sistema continuará lembrando.</span>
                        <button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('extratoDueNotificationModal').remove()">⏳ Lembrar Depois</button>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
    },

    // Compatibilidade direta para recorrências fixas
    async respondRecurrence(id, decision, expectedDueDate) {
        return this.respondPendingItem('fixa', id, decision, expectedDueDate);
    },

    async respondPendingItem(sourceKind, id, decision, expectedDueDate) {
        const key = `${sourceKind}_${id}`;
        if (this._respondingKey) return;

        const isFixa = sourceKind === 'fixa';
        const pool = isFixa ? (this.recurrences || []) : [...(this.pendingLaunches || []), ...(this.data || [])];
        const found = pool.find(r => String(r.id) === String(id));
        const desc = found ? found.description : 'este lançamento';

        if (decision === 'deny') {
            const msg = isFixa
                ? `Confirmar que NÃO houve a retirada de "${desc}" no vencimento ${expectedDueDate ? utils.formatDate(expectedDueDate) : ''}?\n\nNenhum valor será descontado neste mês e o próximo alerta ficará para o mês seguinte.`
                : `Confirmar que NÃO houve a retirada de "${desc}" (${expectedDueDate ? utils.formatDate(expectedDueDate) : ''})?\n\nA saída será marcada como negada e não descontará do saldo do Extrato.`;
            if (!confirm(msg)) return;
        }

        this._respondingKey = key;
        try {
            const url = isFixa
                ? `/api/extrato/recorrencias/${id}/responder`
                : `/api/extrato/${id}/responder`;
            const body = isFixa
                ? { decision, expected_due_date: expectedDueDate || undefined }
                : { decision };

            const res = await app.apiRequest(url, {
                method: 'POST',
                body: JSON.stringify(body)
            });
            const data = await res.json();
            if (!res.ok) {
                alert(data.error || 'Erro ao registrar resposta.');
                await this.checkPendingRecurrences(false);
                return;
            }

            const extratoView = document.getElementById('extratoFinanceiroView');
            const isExtratoVisible = extratoView && !extratoView.classList.contains('hidden');

            if (isExtratoVisible) {
                await this.load({ promptDue: false });
            } else {
                await this.checkPendingRecurrences(false);
            }

            const remainingDue = this._getDueItems();
            if (document.getElementById('extratoDueNotificationModal')) {
                if (remainingDue.length > 0) {
                    this.showDueNotificationModal();
                } else {
                    document.getElementById('extratoDueNotificationModal').remove();
                }
            }
            if (document.getElementById('extratoRecurrencesListModal')) {
                this.openRecurrencesModal();
            }
        } catch (e) {
            console.error('Erro ao responder pendência:', e);
            alert('Erro de conexão ao registrar confirmação/negativa.');
        } finally {
            this._respondingKey = null;
        }
    },

    // ==========================================
    // GESTÃO DE RECORRÊNCIAS FIXAS CADASTRADAS
    // ==========================================

    async openRecurrencesModal() {
        await this.checkPendingRecurrences(false);

        const existing = document.getElementById('extratoRecurrencesListModal');
        if (existing) existing.remove();

        const list = this.recurrences || [];
        let bodyHtml = '';

        if (list.length === 0) {
            bodyHtml = `
                <div style="text-align: center; padding: 2rem 1rem; color: var(--text-muted);">
                    Nenhuma recorrência fixa cadastrada no momento.<br>
                    <small>Clique em "+ Nova Recorrência Fixa" abaixo para cadastrar uma retirada ou entrada fixa mensal.</small>
                </div>
            `;
        } else {
            bodyHtml = list.map(item => {
                const isSaida = item.type !== 'entrada';
                const isBankDeposit = isSaida && Boolean(Number(item.is_bank_deposit));
                const bankBadge = isBankDeposit
                    ? ` <span style="font-size: 0.7rem; padding: 0.1rem 0.42rem; border-radius: 4px; background: rgba(59, 130, 246, 0.16); color: #60a5fa; font-weight: 600;">🏦 Depósito Bancário</span>`
                    : '';
                const color = isSaida ? 'var(--error-color)' : 'var(--success-color)';
                const nextStr = item.next_due_date ? utils.formatDate(item.next_due_date) : '-';
                const statusHtml = item.is_due
                    ? `<span style="color: var(--warning-color); font-weight: 700;">⚠️ No vencimento (${app.escapeHtml(nextStr)}) — Aguardando confirmação</span>`
                    : `<span style="color: var(--success-color);">🟢 Próximo vencimento: <strong>${app.escapeHtml(nextStr)}</strong> (todo dia ${item.due_day})</span>`;
                const lastInfo = item.last_decision
                    ? `<div style="font-size: 0.75rem; color: var(--text-muted); margin-top: 0.15rem;">Último ciclo (${item.last_decision_date ? utils.formatDate(item.last_decision_date) : '-'}): <strong>${app.escapeHtml(item.last_decision)}</strong> por ${app.escapeHtml(item.last_decision_by || '-')}</div>`
                    : '';

                const dueActions = item.is_due
                    ? `
                        <button type="button" class="btn btn-sm" style="background: var(--success-color); color: #fff;" onclick="extrato.respondPendingItem('fixa', '${app.escapeHtml(String(item.id))}', 'confirm', '${app.escapeHtml(item.next_due_date || '')}')" title="Confirmar movimentação deste mês">✅ Confirmar</button>
                        <button type="button" class="btn btn-sm" style="background: var(--error-color); color: #fff;" onclick="extrato.respondPendingItem('fixa', '${app.escapeHtml(String(item.id))}', 'deny', '${app.escapeHtml(item.next_due_date || '')}')" title="Negar movimentação neste mês">❌ Negar</button>
                    `
                    : '';

                return `
                    <div style="background: var(--bg-secondary); border: 1px solid var(--border-color); border-left: 4px solid ${color}; border-radius: 8px; padding: 0.85rem 1rem; margin-bottom: 0.65rem; display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap;">
                        <div style="flex: 1; min-width: 210px;">
                            <div style="font-weight: 700; color: var(--text-primary);">
                                ${app.escapeHtml(item.description || '')}${bankBadge}
                                <span style="margin-left: 0.4rem; color: ${color};">${isSaida ? '-' : '+'}${this.formatCurrency(item.amount)}</span>
                            </div>
                            <div style="font-size: 0.82rem; margin-top: 0.2rem;">${statusHtml}</div>
                            ${lastInfo}
                        </div>
                        <div style="display: flex; gap: 0.4rem; flex-wrap: wrap; align-items: center;">
                            ${dueActions}
                            <button type="button" class="btn btn-sm btn-secondary" onclick="extrato.openEditRecurrenceModal('${app.escapeHtml(String(item.id))}')" title="Editar recorrência fixa">✏️</button>
                            <button type="button" class="btn btn-sm" style="background: var(--error-color); color: #fff;" onclick="extrato.deleteRecurrence('${app.escapeHtml(String(item.id))}')" title="Encerrar recorrência fixa">🗑️</button>
                        </div>
                    </div>
                `;
            }).join('');
        }

        const modalHtml = `
            <div id="extratoRecurrencesListModal" class="modal active" style="display: flex; position: fixed; z-index: 1020; left: 0; top: 0; width: 100%; height: 100%; overflow: auto; background-color: rgba(0,0,0,0.65); justify-content: center; align-items: center;">
                <div class="modal-content card" style="width: 620px; max-width: 94%; max-height: 86vh; display: flex; flex-direction: column; background: var(--bg-card); padding: 1.75rem; border-radius: 12px; border: 1px solid var(--border-color); position: relative;">
                    <span onclick="document.getElementById('extratoRecurrencesListModal').remove()" style="position: absolute; right: 16px; top: 12px; font-size: 24px; cursor: pointer; color: var(--text-muted);">&times;</span>
                    <h3 style="margin: 0 0 0.35rem 0; color: var(--text-primary);">🔁 Recorrências Fixas</h3>
                    <p style="margin: 0 0 1rem 0; font-size: 0.85rem; color: var(--text-muted);">
                        Lançamentos com vencimento mensal contínuo. A cada vencimento o sistema notifica solicitando confirmação ou negativa da retirada/entrada.
                    </p>
                    <div style="overflow-y: auto; flex: 1; padding-right: 0.2rem;">
                        ${bodyHtml}
                    </div>
                    <div style="margin-top: 1rem; padding-top: 0.85rem; border-top: 1px solid var(--border-color); display: flex; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap;">
                        <button type="button" class="btn btn-primary btn-sm" onclick="document.getElementById('extratoRecurrencesListModal').remove(); extrato.openAddModal('fixa');">+ Nova Recorrência Fixa</button>
                        <button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('extratoRecurrencesListModal').remove()">Fechar</button>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
    },

    openEditRecurrenceModal(id) {
        const rec = (this.recurrences || []).find(r => String(r.id) === String(id));
        if (!rec) return;
        const listModal = document.getElementById('extratoRecurrencesListModal');
        if (listModal) listModal.remove();
        this._openModal(null, 'fixa', rec);
    },

    async deleteRecurrence(id) {
        if (!confirm('Deseja encerrar esta recorrência fixa? Os lançamentos passados já confirmados no extrato serão mantidos, mas não haverá novas notificações futuras.')) return;
        try {
            const res = await app.apiRequest(`/api/extrato/recorrencias/${id}`, { method: 'DELETE' });
            if (res.ok) {
                await this.load({ promptDue: false });
                if (document.getElementById('extratoRecurrencesListModal')) {
                    this.openRecurrencesModal();
                }
            } else {
                const err = await res.json();
                alert(err.error || 'Erro ao excluir recorrência fixa');
            }
        } catch (e) {
            console.error(e);
            alert('Erro de conexão ao excluir recorrência fixa');
        }
    },

    // ==========================================
    // RENDERIZAÇÃO DO EXTRATO (MENSAL OU TODOS OS MESES)
    // ==========================================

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

    _buildFluxoDetailHtml(events) {
        if (!events || events.length === 0) {
            return `<td colspan="6" style="padding: 1rem; text-align: center; color: var(--text-muted); font-size: 0.85rem;">Nenhum evento encontrado no Fluxo Financeiro para este mês.</td>`;
        }

        const detailRows = events.map(ev => {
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

        return `
            <td colspan="6" style="padding: 0.75rem 1.25rem; border-bottom: 2px solid var(--border-color);">
                <div style="font-size: 0.78rem; font-weight: 700; text-transform: uppercase; color: var(--text-muted); margin-bottom: 0.5rem;">
                    Composição do Saldo Herdado do Fluxo (${events.length} evento(s))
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
    },

    render() {
        const isMultiMonth = this.periodMode !== 'mes';
        const singleMonthVal = (document.getElementById('extratoFilterMonth') && document.getElementById('extratoFilterMonth').value) || this.currentMonth;
        const todayRef = this.serverToday || (() => {
            const n = new Date();
            return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
        })();

        const fluxoByMonth = new Map();
        const txByMonth = new Map();
        const monthSet = new Set();

        if (!isMultiMonth && singleMonthVal) {
            monthSet.add(singleMonthVal);
        }

        (this.fluxoData || []).forEach(ev => {
            const mKey = isMultiMonth ? this._getFluxoMonthKey(ev) : singleMonthVal;
            if (!mKey) return;
            monthSet.add(mKey);
            if (!fluxoByMonth.has(mKey)) fluxoByMonth.set(mKey, []);
            fluxoByMonth.get(mKey).push(ev);
        });

        (this.data || []).forEach(tx => {
            if (tx.status === 'negado') return;
            const mKey = isMultiMonth ? (String(tx.date || '').slice(0, 7) || 'sem-data') : singleMonthVal;
            if (!mKey) return;
            monthSet.add(mKey);
            if (!txByMonth.has(mKey)) txByMonth.set(mKey, []);
            txByMonth.get(mKey).push(tx);
        });

        const chronologicalMonths = Array.from(monthSet).sort((a, b) => a.localeCompare(b));

        let runningBalance = 0;
        let grandSaldoFluxo = 0;
        let grandEnviadoFluxo = 0;
        let grandRetornoFluxo = 0;
        let grandFinalizedCount = 0;
        let grandAguardandoCount = 0;
        let grandSemMontagemCount = 0;
        let totalEntradas = 0;
        let totalSaidas = 0;
        let countEntradas = 0;
        let countSaidas = 0;
        let countSaidasPendentes = 0;

        const monthLedgers = [];

        chronologicalMonths.forEach(mKey => {
            const events = fluxoByMonth.get(mKey) || [];
            let mSaldoFluxo = 0;
            let mEnviado = 0;
            let mRetorno = 0;
            let mFinalized = 0;
            let mAguardando = 0;
            let mSemMontagem = 0;

            events.forEach(ev => {
                const { montado, desmontado, diff, isSemMontagem, isAguardando } = this._classifyFluxoItem(ev);
                mEnviado += montado;
                mRetorno += desmontado;
                if (isSemMontagem) {
                    mSemMontagem++;
                } else if (isAguardando) {
                    mAguardando++;
                } else {
                    mFinalized++;
                    mSaldoFluxo += diff;
                }
            });

            mSaldoFluxo = Math.round(mSaldoFluxo * 100) / 100;
            mEnviado = Math.round(mEnviado * 100) / 100;
            mRetorno = Math.round(mRetorno * 100) / 100;

            grandSaldoFluxo += mSaldoFluxo;
            grandEnviadoFluxo += mEnviado;
            grandRetornoFluxo += mRetorno;
            grandFinalizedCount += mFinalized;
            grandAguardandoCount += mAguardando;
            grandSemMontagemCount += mSemMontagem;

            runningBalance = Math.round((runningBalance + mSaldoFluxo) * 100) / 100;
            const fluxoRunBal = runningBalance;

            const txsChrono = [...(txByMonth.get(mKey) || [])].sort((a, b) => {
                const da = String(a.date || '');
                const dbStr = String(b.date || '');
                if (da !== dbStr) return da.localeCompare(dbStr);
                const ca = String(a.created_at || '');
                const cb = String(b.created_at || '');
                if (ca !== cb) return ca.localeCompare(cb);
                return String(a.id || '').localeCompare(String(b.id || ''));
            });

            const txsWithRunning = txsChrono.map(tx => {
                const val = Math.round((parseFloat(tx.amount) || 0) * 100) / 100;
                const isPending = tx.status === 'pendente';

                if (isPending) {
                    if (tx.type === 'saida') countSaidasPendentes++;
                    return { ...tx, isPending: true, runningBalance: null };
                }

                if (tx.type === 'entrada') {
                    totalEntradas += val;
                    countEntradas++;
                    runningBalance = Math.round((runningBalance + val) * 100) / 100;
                } else {
                    totalSaidas += val;
                    countSaidas++;
                    runningBalance = Math.round((runningBalance - val) * 100) / 100;
                }
                return { ...tx, isPending: false, runningBalance };
            });

            monthLedgers.push({
                monthKey: mKey,
                events,
                mSaldoFluxo,
                mEnviado,
                mRetorno,
                mFinalized,
                mAguardando,
                mSemMontagem,
                fluxoRunBal,
                txsChrono: txsWithRunning
            });
        });

        grandSaldoFluxo = Math.round(grandSaldoFluxo * 100) / 100;
        grandEnviadoFluxo = Math.round(grandEnviadoFluxo * 100) / 100;
        grandRetornoFluxo = Math.round(grandRetornoFluxo * 100) / 100;
        totalEntradas = Math.round(totalEntradas * 100) / 100;
        totalSaidas = Math.round(totalSaidas * 100) / 100;
        const saldoFinal = Math.round((grandSaldoFluxo + totalEntradas - totalSaidas) * 100) / 100;

        this.lastMetrics = {
            saldoFluxo: grandSaldoFluxo,
            enviadoFluxo: grandEnviadoFluxo,
            retornoFluxo: grandRetornoFluxo,
            totalEntradas,
            totalSaidas,
            saldoFinal,
            finalizedCount: grandFinalizedCount,
            aguardandoCount: grandAguardandoCount
        };

        // Atualizar títulos e valores dos Cards KPI
        const titleFluxo = document.getElementById('extratoTitleFluxo');
        if (titleFluxo) {
            titleFluxo.textContent = isMultiMonth
                ? (this.periodMode === 'este_ano' ? 'Saldo Fluxo no Ano (Herdado)' : 'Saldo Geral Fluxo (Todos os Meses)')
                : 'Saldo Mensal Fluxo (Herdado)';
        }
        const titleSaldoFinal = document.getElementById('extratoTitleSaldoFinal');
        if (titleSaldoFinal) {
            titleSaldoFinal.textContent = isMultiMonth
                ? (this.periodMode === 'este_ano' ? 'Saldo Final do Ano' : 'Saldo Geral Acumulado')
                : 'Saldo Final do Mês';
        }

        const elSaldoFluxo = document.getElementById('extratoSaldoFluxo');
        if (elSaldoFluxo) {
            elSaldoFluxo.textContent = (grandSaldoFluxo > 0 ? '+' : '') + this.formatCurrency(grandSaldoFluxo);
            elSaldoFluxo.style.color = grandSaldoFluxo < 0 ? 'var(--error-color)' : (grandSaldoFluxo > 0 ? '#3b82f6' : 'var(--primary)');
        }
        const subFluxo = document.getElementById('extratoSubFluxo');
        if (subFluxo) {
            const parts = [];
            if (isMultiMonth) parts.push(`${monthLedgers.length} mês(es)`);
            parts.push(`${grandFinalizedCount} finalizado(s)`);
            if (grandAguardandoCount > 0) parts.push(`${grandAguardandoCount} aguardando`);
            if (grandSemMontagemCount > 0) parts.push(`${grandSemMontagemCount} s/ montagem`);
            subFluxo.textContent = parts.join(' • ');
        }

        const elEntradas = document.getElementById('extratoTotalEntradas');
        if (elEntradas) elEntradas.textContent = this.formatCurrency(totalEntradas);
        const subEntradas = document.getElementById('extratoSubEntradas');
        if (subEntradas) subEntradas.textContent = `${countEntradas} lançamento(s)`;

        const elSaidas = document.getElementById('extratoTotalSaidas');
        if (elSaidas) elSaidas.textContent = this.formatCurrency(totalSaidas);
        const subSaidas = document.getElementById('extratoSubSaidas');
        if (subSaidas) {
            subSaidas.textContent = countSaidasPendentes > 0
                ? `${countSaidas} confirmada(s) • ${countSaidasPendentes} pendente(s)`
                : `${countSaidas} lançamento(s)`;
        }

        const saldoFinalEl = document.getElementById('extratoSaldoFinal');
        if (saldoFinalEl) {
            saldoFinalEl.textContent = (saldoFinal > 0 ? '+' : '') + this.formatCurrency(saldoFinal);
        }
        const subSaldoFinal = document.getElementById('extratoSubSaldoFinal');
        if (subSaldoFinal) {
            subSaldoFinal.textContent = 'Fluxo + Entradas − Saídas confirmadas';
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

        const filterType = (document.getElementById('extratoFilterType') && document.getElementById('extratoFilterType').value) || 'todos';
        const searchVal = (document.getElementById('extratoFilterSearch') && document.getElementById('extratoFilterSearch').value || '').toLowerCase().trim();
        const hasTxFilter = filterType !== 'todos' || searchVal !== '';

        const orderedLedgers = this.sortDir === 'asc' ? [...monthLedgers] : [...monthLedgers].reverse();
        const csvExportRows = [];
        let renderedAnyRow = false;

        orderedLedgers.forEach(ledger => {
            const [yearStr, monthStr] = (ledger.monthKey || '').split('-');
            const monthName = this.MONTH_NAMES[(parseInt(monthStr, 10) || 1) - 1] || ledger.monthKey;

            const orderedTxs = this.sortDir === 'asc' ? [...ledger.txsChrono] : [...ledger.txsChrono].reverse();
            const filteredTxs = orderedTxs.filter(item => {
                if (filterType === 'deposito_bancario') {
                    if (!(item.type === 'saida' && Number(item.is_bank_deposit))) return false;
                } else if (filterType !== 'todos' && item.type !== filterType) {
                    return false;
                }
                if (searchVal) {
                    const bankTerms = (!item.type || item.type === 'saida') && Number(item.is_bank_deposit)
                        ? 'deposito bancario depósito bancário'
                        : '';
                    const hay = `${item.description || ''} ${item.created_by || ''} ${bankTerms}`.toLowerCase();
                    if (!hay.includes(searchVal)) return false;
                }
                return true;
            });

            const showFluxoRow = !isMultiMonth || !hasTxFilter;

            const renderFluxoRowForMonth = () => {
                if (!showFluxoRow) return;
                renderedAnyRow = true;

                const isExpanded = this.expandedFluxoMonths.has(ledger.monthKey);
                const chevron = isExpanded ? '▼' : '▶';
                const fluxoDiffColor = ledger.mSaldoFluxo > 0 ? '#3b82f6' : (ledger.mSaldoFluxo < 0 ? 'var(--error-color)' : 'var(--success-color)');
                const runColor = ledger.fluxoRunBal > 0 ? 'var(--success-color)' : (ledger.fluxoRunBal < 0 ? 'var(--error-color)' : 'var(--text-secondary)');

                const trFluxo = document.createElement('tr');
                trFluxo.style.backgroundColor = 'rgba(99, 102, 241, 0.09)';
                trFluxo.style.cursor = 'pointer';
                trFluxo.title = `Clique para expandir ou recolher os eventos do Fluxo de ${monthName}/${yearStr || ''}`;
                trFluxo.onclick = () => this.toggleFluxoDetails(ledger.monthKey);

                trFluxo.innerHTML = `
                    <td style="text-align: center; font-weight: bold; color: var(--primary-light); white-space: nowrap;">${chevron} ${app.escapeHtml(monthStr || '')}/${app.escapeHtml(yearStr || '')}</td>
                    <td style="font-weight: bold; font-size: 0.93rem;">
                        MÊS ${app.escapeHtml(monthName)}${isMultiMonth && yearStr ? ` / ${app.escapeHtml(yearStr)}` : ''}
                        <span style="margin: 0 8px; color: var(--text-muted);">|</span>
                        <span style="color: var(--primary);">ENVIADO: ${this.formatCurrency(ledger.mEnviado)}</span>
                        <span style="margin: 0 8px; color: var(--text-muted);">|</span>
                        <span style="color: var(--success-color);">RETORNO: ${this.formatCurrency(ledger.mRetorno)}</span>
                        <div style="font-size: 0.76rem; font-weight: 500; color: var(--text-muted); margin-top: 0.2rem;">
                            ${ledger.events.length} evento(s) no mês (${ledger.mFinalized} finalizado(s)${ledger.mAguardando > 0 ? `, ${ledger.mAguardando} aguardando` : ''}${ledger.mSemMontagem > 0 ? `, ${ledger.mSemMontagem} sem montagem` : ''}) — clique para ${isExpanded ? 'ocultar' : 'detalhar'}
                        </div>
                    </td>
                    <td style="text-align: center; font-weight: bold; color: var(--primary-light);">FLUXO</td>
                    <td style="text-align: right; font-weight: bold; white-space: nowrap; color: ${fluxoDiffColor};">${ledger.mSaldoFluxo > 0 ? '+' : ''}${this.formatCurrency(ledger.mSaldoFluxo)}</td>
                    <td style="text-align: right; font-weight: 600; white-space: nowrap; color: ${runColor};">${ledger.fluxoRunBal > 0 ? '+' : ''}${this.formatCurrency(ledger.fluxoRunBal)}</td>
                    <td style="text-align: center; color: var(--text-muted); font-size: 0.8rem;">Mensal</td>
                `;
                tbody.appendChild(trFluxo);

                csvExportRows.push({
                    isFluxoSummary: true,
                    date: `${monthStr || ''}/${yearStr || ''}`,
                    description: `MÊS ${monthName}/${yearStr || ''} - FLUXO (Enviado: ${this.formatCurrency(ledger.mEnviado)} | Retorno: ${this.formatCurrency(ledger.mRetorno)})`,
                    typeLabel: 'FLUXO',
                    signedAmount: ledger.mSaldoFluxo,
                    runningBalance: ledger.fluxoRunBal,
                    created_by: 'Sistema'
                });

                if (isExpanded) {
                    const trDetails = document.createElement('tr');
                    trDetails.style.backgroundColor = 'var(--bg-secondary)';
                    trDetails.innerHTML = this._buildFluxoDetailHtml(ledger.events);
                    tbody.appendChild(trDetails);
                }
            };

            const renderTransactionsForMonth = () => {
                filteredTxs.forEach(item => {
                    renderedAnyRow = true;
                    const tr = document.createElement('tr');
                    const isEntrada = item.type === 'entrada';
                    const isPending = Boolean(item.isPending);
                    const isDueNow = isPending && item.date && String(item.date) <= todayRef;

                    let typeColor = isEntrada ? 'var(--success-color)' : 'var(--error-color)';
                    let typeLabel = isEntrada ? 'Entrada 🔼' : 'Saída 🔽';
                    if (isPending) {
                        typeColor = 'var(--warning-color)';
                        typeLabel = isDueNow ? '🔔 Aguardando Confirmação' : '🗓️ Saída Agendada';
                        tr.style.opacity = '0.92';
                        tr.style.background = isDueNow ? 'rgba(245, 158, 11, 0.08)' : 'transparent';
                    }

                    const dateStr = item.date ? utils.formatDate(item.date) : '-';
                    const val = parseFloat(item.amount) || 0;
                    const valStr = this.formatCurrency(val);

                    const isBankDeposit = !isEntrada && Boolean(Number(item.is_bank_deposit));
                    const bankTag = isBankDeposit
                        ? ` <span style="font-size: 0.72rem; padding: 0.12rem 0.45rem; border-radius: 4px; background: rgba(59, 130, 246, 0.16); color: #60a5fa; font-weight: 600;">🏦 Depósito Bancário</span>`
                        : '';

                    const isSaqueTroco = isEntrada && Boolean(item.provision_id);
                    const provAmt = parseFloat(item.provisioned_amount) || 0;
                    const saqueDiverged = isSaqueTroco && provAmt > 0 && Math.abs(val - provAmt) >= 0.01;
                    const saqueTrocoTag = isSaqueTroco
                        ? ` <span style="font-size: 0.72rem; padding: 0.12rem 0.45rem; border-radius: 4px; background: rgba(168, 85, 247, 0.16); color: #c084fc; font-weight: 600;">🏦 Provisionamento</span>${saqueDiverged ? ` <span style="font-size: 0.72rem; color: var(--warning-color); font-weight: 600;">(Prov.: ${this.formatCurrency(provAmt)})</span>` : ''}`
                        : '';

                    const isFromFixed = item.recurrence_group && String(item.recurrence_group).startsWith('fixa_');
                    const fixedTag = isFromFixed
                        ? ` <span style="font-size: 0.7rem; padding: 0.1rem 0.4rem; border-radius: 4px; background: rgba(99, 102, 241, 0.16); color: var(--primary-light); font-weight: 600;">🔁 Fixa</span>`
                        : '';

                    const authorMeta = item.created_by
                        ? `<div style="font-size: 0.74rem; color: var(--text-muted); margin-top: 0.15rem;">Por: ${app.escapeHtml(item.created_by)}${item.responded_by ? ` • Confirmado por: ${app.escapeHtml(item.responded_by)}` : ''}${item.updated_by ? ` • Editado por: ${app.escapeHtml(item.updated_by)}` : ''}</div>`
                        : '';

                    let runCellHtml = '';
                    if (isPending) {
                        runCellHtml = `<td style="text-align: right; font-size: 0.78rem; color: var(--warning-color); white-space: nowrap;">Pendente</td>`;
                    } else {
                        const runBal = item.runningBalance ?? grandSaldoFluxo;
                        const runColor = runBal > 0 ? 'var(--success-color)' : (runBal < 0 ? 'var(--error-color)' : 'var(--text-secondary)');
                        runCellHtml = `<td style="text-align: right; font-weight: 600; color: ${runColor}; white-space: nowrap;">${runBal > 0 ? '+' : ''}${this.formatCurrency(runBal)}</td>`;
                    }

                    const pendingConfirmButtons = isPending
                        ? `
                            <button class="btn btn-sm" style="background: var(--success-color); color: #fff; margin-right: 0.3rem;" onclick="extrato.respondPendingItem('lancamento', '${app.escapeHtml(String(item.id))}', 'confirm', '${app.escapeHtml(item.date || '')}')" title="Confirmar que houve a retirada">✅</button>
                            <button class="btn btn-sm" style="background: var(--warning-color); color: #000; margin-right: 0.3rem;" onclick="extrato.respondPendingItem('lancamento', '${app.escapeHtml(String(item.id))}', 'deny', '${app.escapeHtml(item.date || '')}')" title="Negar (não houve retirada)">❌</button>
                        `
                        : '';

                    tr.innerHTML = `
                        <td style="text-align: center; white-space: nowrap;">${app.escapeHtml(dateStr)}</td>
                        <td style="word-break: break-word;">
                            <div>${app.escapeHtml(item.description || '-')}${bankTag}${saqueTrocoTag}${fixedTag}</div>
                            ${authorMeta}
                        </td>
                        <td style="text-align: center; color: ${typeColor}; font-weight: bold; white-space: nowrap; font-size: 0.85rem;">${typeLabel}</td>
                        <td style="text-align: right; font-weight: bold; color: ${typeColor}; white-space: nowrap;">${isEntrada ? '+' : '-'}${valStr}</td>
                        ${runCellHtml}
                        <td style="text-align: center; white-space: nowrap;">
                            ${pendingConfirmButtons}
                            <button class="btn btn-sm btn-secondary" style="margin-right: 0.3rem;" onclick="extrato.openEditModal('${app.escapeHtml(String(item.id))}')" title="Editar lançamento">✏️</button>
                            <button class="btn btn-sm" style="background: var(--error-color); color: white;" onclick="extrato.delete('${app.escapeHtml(String(item.id))}')" title="Excluir lançamento">🗑️</button>
                        </td>
                    `;
                    tbody.appendChild(tr);

                    if (!isPending) {
                        csvExportRows.push({
                            isFluxoSummary: false,
                            date: dateStr,
                            description: item.description || '',
                            typeLabel: isEntrada ? 'Entrada' : (isBankDeposit ? 'Saida (Deposito Bancario)' : 'Saida'),
                            signedAmount: (isEntrada ? 1 : -1) * val,
                            runningBalance: item.runningBalance ?? grandSaldoFluxo,
                            created_by: item.created_by || ''
                        });
                    }
                });
            };

            renderFluxoRowForMonth();
            renderTransactionsForMonth();
        });

        this.lastRenderedRows = csvExportRows;

        if (!isMultiMonth && filteredTxsCount(orderedLedgers, filterType, searchVal) === 0) {
            const trEmpty = document.createElement('tr');
            const emptyMsg = this.data.length === 0
                ? 'Nenhum lançamento avulso registrado neste mês.'
                : 'Nenhum lançamento corresponde aos filtros selecionados.';
            trEmpty.innerHTML = `<td colspan="6" class="text-center text-muted" style="padding: 1.5rem;">${emptyMsg}</td>`;
            tbody.appendChild(trEmpty);
        } else if (isMultiMonth && !renderedAnyRow) {
            const trEmpty = document.createElement('tr');
            trEmpty.innerHTML = `<td colspan="6" class="text-center text-muted" style="padding: 1.5rem;">Nenhuma movimentação ou lançamento encontrado para os filtros selecionados.</td>`;
            tbody.appendChild(trEmpty);
        }

        function filteredTxsCount(ledgers, fType, sVal) {
            let n = 0;
            ledgers.forEach(l => {
                l.txsChrono.forEach(tx => {
                    if (fType === 'deposito_bancario') {
                        if (!(tx.type === 'saida' && Number(tx.is_bank_deposit))) return;
                    } else if (fType !== 'todos' && tx.type !== fType) {
                        return;
                    }
                    if (sVal) {
                        const bankTerms = (!tx.type || tx.type === 'saida') && Number(tx.is_bank_deposit)
                            ? 'deposito bancario depósito bancário'
                            : '';
                        const hay = `${tx.description || ''} ${tx.created_by || ''} ${bankTerms}`.toLowerCase();
                        if (!hay.includes(sVal)) return;
                    }
                    n++;
                });
            });
            return n;
        }
    },

    // ==========================================
    // MODAL DE NOVO / EDITAR LANÇAMENTO OU RECORRÊNCIA FIXA
    // ==========================================

    openAddModal(defaultRecurrence = 'unica') {
        this._openModal(null, defaultRecurrence, null);
    },

    openEditModal(id) {
        const item = this.data.find(x => String(x.id) === String(id));
        if (!item) return;
        this._openModal(item, 'unica', null);
    },

    onModalRecurrenceChange() {
        const recSel = document.getElementById('extratoNewRecurrence');
        const typeSel = document.getElementById('extratoNewType');
        const instWrap = document.getElementById('extratoInstallmentsWrapper');
        const fixedHint = document.getElementById('extratoFixedHint');
        const dateLabel = document.getElementById('extratoDateLabel');
        const bankGroup = document.getElementById('extratoBankDepositGroup');
        const bankCb = document.getElementById('extratoBankDepositCheckbox');
        const descLabel = document.getElementById('extratoDescLabel');
        const descInput = document.getElementById('extratoNewDesc');

        const recVal = recSel ? recSel.value : 'unica';
        const typeVal = typeSel ? typeSel.value : 'saida';
        const isEditingTx = Boolean(this.editingId);

        if (bankGroup) {
            bankGroup.style.display = typeVal === 'saida' ? 'block' : 'none';
        }
        if (typeVal !== 'saida' && bankCb) {
            bankCb.checked = false;
        }

        const isBankChecked = typeVal === 'saida' && Boolean(bankCb && bankCb.checked);
        if (descLabel) {
            descLabel.textContent = isBankChecked ? 'Descrição (opcional)' : 'Descrição';
        }
        if (descInput) {
            descInput.placeholder = isBankChecked
                ? 'Ex: Banco / Agência / Comprovante (ou deixe em branco)...'
                : 'Ex: Retirada mensal, Aluguel, Reposição...';
        }

        if (instWrap) instWrap.style.display = (!isEditingTx && recVal === 'mensal') ? 'block' : 'none';

        if (fixedHint) {
            if (isEditingTx) {
                fixedHint.style.display = 'none';
            } else if (typeVal === 'saida') {
                fixedHint.style.display = 'block';
                if (recVal === 'fixa') {
                    fixedHint.textContent = '🔔 Todo mês no dia do vencimento, o sistema notificará questionando se houve a retirada até você confirmar ou negar.';
                } else if (recVal === 'mensal') {
                    fixedHint.textContent = '🔔 Na data de vencimento de cada parcela, o sistema notificará questionando se houve a retirada até você confirmar ou negar.';
                } else {
                    fixedHint.textContent = '🔔 Na data desta saída, o sistema notificará questionando se houve a retirada até você confirmar ou negar.';
                }
            } else if (recVal === 'fixa') {
                fixedHint.style.display = 'block';
                fixedHint.textContent = '🔔 Todo mês no dia do vencimento, o sistema notificará questionando se houve a entrada até você confirmar ou negar.';
            } else {
                fixedHint.style.display = 'none';
            }
        }

        if (dateLabel) {
            if (this.editingRecurrenceId) {
                dateLabel.textContent = 'Próximo Vencimento';
            } else if (recVal === 'fixa') {
                dateLabel.textContent = 'Data do 1º Vencimento';
            } else if (typeVal === 'saida') {
                dateLabel.textContent = 'Data da Saída / Vencimento';
            } else {
                dateLabel.textContent = 'Data';
            }
        }
    },

    formatNumberBr(num) {
        const n = Number(num);
        if (!Number.isFinite(n) || n <= 0) return '';
        return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    },

    parseAmountValue(str) {
        if (str === null || str === undefined) return NaN;
        const raw = String(str).trim();
        if (!raw) return NaN;
        const cleaned = raw.replace(/[^\d.,]/g, '');
        if (!cleaned) return NaN;
        if (cleaned.includes(',')) {
            return parseFloat(cleaned.replace(/\./g, '').replace(',', '.'));
        }
        return parseFloat(cleaned.replace(/\./g, ''));
    },

    formatAmountInput(el) {
        if (!el) return;
        const prevVal = el.value;
        const cursor = el.selectionStart != null ? el.selectionStart : prevVal.length;

        let sigBeforeCursor = 0;
        for (let i = 0; i < cursor; i++) {
            if (/[\d,]/.test(prevVal[i])) sigBeforeCursor++;
        }

        const raw = prevVal.replace(/[^\d,]/g, '');
        const commaIdx = raw.indexOf(',');
        let intPart = commaIdx >= 0 ? raw.slice(0, commaIdx) : raw;
        const decPart = commaIdx >= 0 ? raw.slice(commaIdx + 1).replace(/,/g, '').slice(0, 2) : null;

        intPart = intPart.replace(/^0+(?=\d)/, '');
        if (intPart === '' && decPart !== null) {
            intPart = '0';
        }

        const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
        const nextVal = decPart !== null ? `${formattedInt},${decPart}` : formattedInt;

        el.value = nextVal;

        if (typeof el.setSelectionRange === 'function') {
            let newPos = 0;
            let seenSig = 0;
            while (newPos < nextVal.length && seenSig < sigBeforeCursor) {
                if (/[\d,]/.test(nextVal[newPos])) seenSig++;
                newPos++;
            }
            el.setSelectionRange(newPos, newPos);
        }
    },

    finalizeAmountInput(el) {
        if (!el || !el.value.trim()) return;
        const parsed = this.parseAmountValue(el.value);
        if (Number.isFinite(parsed) && parsed > 0) {
            el.value = this.formatNumberBr(parsed);
        }
    },

    _openModal(item, defaultRecurrence = 'unica', recurrenceRule = null) {
        const existing = document.getElementById('extratoModal');
        if (existing) existing.remove();

        this.editingId = item ? item.id : null;
        this.editingRecurrenceId = recurrenceRule ? recurrenceRule.id : null;
        const isEditTx = !!item;
        const isEditRec = !!recurrenceRule;
        const inputStyle = 'width: 100%; padding: 0.75rem; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-input); color: var(--text-primary);';

        let modalTitle = '➕ Novo Lançamento';
        if (isEditTx) modalTitle = '✏️ Editar Lançamento';
        if (isEditRec) modalTitle = '🔁 Editar Recorrência Fixa';

        const modalHtml = `
            <div id="extratoModal" class="modal active" style="display: flex; position: fixed; z-index: 1030; left: 0; top: 0; width: 100%; height: 100%; overflow: auto; background-color: rgba(0,0,0,0.65); justify-content: center; align-items: center;">
                <div class="modal-content card" style="width: 440px; max-width: 92%; background: var(--bg-card); padding: 1.85rem; border-radius: 12px; border: 1px solid var(--border-color); position: relative;">
                    <span class="close" onclick="document.getElementById('extratoModal').remove()" style="position: absolute; right: 16px; top: 10px; font-size: 24px; cursor: pointer; color: var(--text-muted);">&times;</span>
                    <h3 style="margin-top: 0; margin-bottom: 1.25rem; color: var(--text-primary);">${modalTitle}</h3>

                    <div class="input-group" style="margin-bottom: 1rem;">
                        <label style="display: block; margin-bottom: 0.45rem; color: var(--text-secondary);">Tipo</label>
                        <select id="extratoNewType" class="form-control" onchange="extrato.onModalRecurrenceChange()" style="${inputStyle}">
                            <option value="saida">Saída / Retirada (-)</option>
                            <option value="entrada">Entrada (+)</option>
                        </select>
                    </div>

                    <div class="input-group" id="extratoBankDepositGroup" style="margin-bottom: 1rem;">
                        <label for="extratoBankDepositCheckbox" style="display: flex; align-items: center; gap: 0.65rem; padding: 0.7rem 0.85rem; border-radius: 8px; border: 1px solid var(--border-color); background: var(--bg-input); cursor: pointer; user-select: none; margin: 0;">
                            <input type="checkbox" id="extratoBankDepositCheckbox" onchange="extrato.onModalRecurrenceChange()" style="width: 18px; height: 18px; cursor: pointer; accent-color: var(--primary);">
                            <div>
                                <strong style="color: var(--text-primary); font-size: 0.92rem;">🏦 Depósito Bancário</strong>
                                <div style="font-size: 0.76rem; color: var(--text-muted);">Marque quando a saída for referente a depósito em conta bancária.</div>
                            </div>
                        </label>
                    </div>

                    <div class="input-group" id="extratoRecurrenceGroup" style="margin-bottom: 1rem; ${(isEditTx || isEditRec) ? 'display: none;' : ''}">
                        <label style="display: block; margin-bottom: 0.45rem; color: var(--text-secondary);">Recorrência</label>
                        <select id="extratoNewRecurrence" class="form-control" onchange="extrato.onModalRecurrenceChange()" style="${inputStyle}">
                            <option value="unica">Única (Lançamento avulso)</option>
                            <option value="fixa">Fixa (Mensal contínua)</option>
                            <option value="mensal">Parcelada / Mensal (Quantidade fixa de meses)</option>
                        </select>
                    </div>

                    <div id="extratoFixedHint" style="display: none; margin-bottom: 1rem; padding: 0.65rem 0.8rem; border-radius: 8px; background: rgba(245, 158, 11, 0.12); border: 1px solid var(--warning-color); color: var(--warning-color); font-size: 0.82rem; line-height: 1.4;"></div>

                    <div class="input-group" id="extratoInstallmentsWrapper" style="margin-bottom: 1rem; display: none;">
                        <label style="display: block; margin-bottom: 0.45rem; color: var(--text-secondary);">Quantidade de Meses</label>
                        <input type="number" id="extratoNewInstallments" min="2" max="60" value="2" class="form-control" style="${inputStyle}">
                    </div>

                    <div class="input-group" style="margin-bottom: 1rem;">
                        <label id="extratoDateLabel" style="display: block; margin-bottom: 0.45rem; color: var(--text-secondary);">Data</label>
                        <input type="date" id="extratoNewDate" class="form-control" style="${inputStyle}">
                    </div>

                    <div class="input-group" style="margin-bottom: 1rem;">
                        <label id="extratoDescLabel" style="display: block; margin-bottom: 0.45rem; color: var(--text-secondary);">Descrição</label>
                        <input type="text" id="extratoNewDesc" class="form-control" placeholder="Ex: Retirada mensal, Aluguel, Reposição..." style="${inputStyle}">
                    </div>

                    <div class="input-group" style="margin-bottom: 1.5rem;">
                        <label style="display: block; margin-bottom: 0.45rem; color: var(--text-secondary);">Valor (R$)</label>
                        <input type="text" inputmode="decimal" id="extratoNewAmount" class="form-control" placeholder="0,00" autocomplete="off" oninput="extrato.formatAmountInput(this)" onblur="extrato.finalizeAmountInput(this)" style="${inputStyle}">
                    </div>

                    <div style="display: flex; gap: 0.75rem; justify-content: flex-end;">
                        <button type="button" class="btn btn-secondary" onclick="document.getElementById('extratoModal').remove()">Cancelar</button>
                        <button type="button" id="extratoSaveBtn" class="btn btn-primary" onclick="extrato.save()">${(isEditTx || isEditRec) ? 'Salvar Alterações' : 'Salvar'}</button>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);

        if (isEditTx) {
            document.getElementById('extratoNewType').value = item.type || 'saida';
            document.getElementById('extratoBankDepositCheckbox').checked = Boolean(Number(item.is_bank_deposit));
            document.getElementById('extratoNewDate').value = item.date || '';
            document.getElementById('extratoNewDesc').value = item.description || '';
            document.getElementById('extratoNewAmount').value = this.formatNumberBr(parseFloat(item.amount));
        } else if (isEditRec) {
            document.getElementById('extratoNewType').value = recurrenceRule.type || 'saida';
            document.getElementById('extratoBankDepositCheckbox').checked = Boolean(Number(recurrenceRule.is_bank_deposit));
            document.getElementById('extratoNewRecurrence').value = 'fixa';
            document.getElementById('extratoNewDate').value = recurrenceRule.next_due_date || '';
            document.getElementById('extratoNewDesc').value = recurrenceRule.description || '';
            document.getElementById('extratoNewAmount').value = this.formatNumberBr(parseFloat(recurrenceRule.amount));
        } else {
            document.getElementById('extratoNewType').value = defaultRecurrence === 'fixa' ? 'saida' : 'saida';
            document.getElementById('extratoBankDepositCheckbox').checked = false;
            document.getElementById('extratoNewRecurrence').value = defaultRecurrence || 'unica';
            const now = new Date();
            const todayMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
            const todayStr = `${todayMonth}-${String(now.getDate()).padStart(2, '0')}`;
            if (this.periodMode !== 'mes') {
                document.getElementById('extratoNewDate').value = todayStr;
            } else {
                const selectedMonth = (document.getElementById('extratoFilterMonth') && document.getElementById('extratoFilterMonth').value) || this.currentMonth || todayMonth;
                document.getElementById('extratoNewDate').value = selectedMonth === todayMonth ? todayStr : `${selectedMonth}-01`;
            }
        }

        this.onModalRecurrenceChange();
    },

    async save() {
        if (this._saving) return;
        const type = document.getElementById('extratoNewType').value;
        const date = document.getElementById('extratoNewDate').value;
        const description = document.getElementById('extratoNewDesc').value.trim();
        const isBankDeposit = type === 'saida' && Boolean(document.getElementById('extratoBankDepositCheckbox') && document.getElementById('extratoBankDepositCheckbox').checked);
        const finalDescription = description || (isBankDeposit ? 'Depósito Bancário' : '');
        const amountRaw = this.parseAmountValue(document.getElementById('extratoNewAmount').value);
        const recurrence = document.getElementById('extratoNewRecurrence') ? document.getElementById('extratoNewRecurrence').value : 'unica';
        const installments = document.getElementById('extratoNewInstallments') ? document.getElementById('extratoNewInstallments').value : 1;

        if (!date || !finalDescription || !Number.isFinite(amountRaw) || amountRaw <= 0) {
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
            const isEditTx = !!this.editingId;
            const isEditRec = !!this.editingRecurrenceId;

            let url = '/api/extrato';
            let method = 'POST';
            let payload = {
                type,
                date,
                description: finalDescription,
                amount: amountRaw,
                recurrence,
                installments,
                is_bank_deposit: isBankDeposit
            };

            if (isEditTx) {
                url = `/api/extrato/${this.editingId}`;
                method = 'PUT';
                payload = {
                    type,
                    date,
                    description: finalDescription,
                    amount: amountRaw,
                    is_bank_deposit: isBankDeposit
                };
            } else if (isEditRec) {
                url = `/api/extrato/recorrencias/${this.editingRecurrenceId}`;
                method = 'PUT';
                payload = {
                    type,
                    next_due_date: date,
                    description: finalDescription,
                    amount: amountRaw,
                    is_bank_deposit: isBankDeposit
                };
            }

            const res = await app.apiRequest(url, {
                method,
                body: JSON.stringify(payload)
            });

            if (res.ok) {
                const respData = await res.json();
                const modal = document.getElementById('extratoModal');
                if (modal) modal.remove();
                this.editingId = null;
                this.editingRecurrenceId = null;

                await this.load({ promptDue: Boolean(respData.is_due_now || isEditRec) });
            } else {
                const err = await res.json();
                alert(err.error || 'Erro ao salvar lançamento');
                if (btn) {
                    btn.disabled = false;
                    btn.textContent = (isEditTx || isEditRec) ? 'Salvar Alterações' : 'Salvar';
                }
            }
        } catch (e) {
            console.error(e);
            alert('Erro de conexão ao salvar lançamento');
            if (btn) {
                btn.disabled = false;
                btn.textContent = (this.editingId || this.editingRecurrenceId) ? 'Salvar Alterações' : 'Salvar';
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
        const periodTag = this.periodMode === 'todos'
            ? 'todos_os_meses'
            : (this.periodMode === 'este_ano'
                ? String(new Date().getFullYear())
                : ((document.getElementById('extratoFilterMonth') && document.getElementById('extratoFilterMonth').value) || this.currentMonth || 'mes'));

        const metrics = this.lastMetrics || { saldoFluxo: 0, enviadoFluxo: 0, retornoFluxo: 0, totalEntradas: 0, totalSaidas: 0, saldoFinal: 0 };
        const escCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
        const fmtNum = (n) => (Number(n) || 0).toFixed(2).replace('.', ',');

        const lines = [
            ['Data / Mes', 'Descricao', 'Tipo', 'Valor (R$)', 'Saldo Acumulado (R$)', 'Autor'].join(';')
        ];

        (this.lastRenderedRows || []).forEach(row => {
            lines.push([
                escCsv(row.date || ''),
                escCsv(row.description || ''),
                escCsv(row.typeLabel || ''),
                fmtNum(row.signedAmount),
                fmtNum(row.runningBalance),
                escCsv(row.created_by || '')
            ].join(';'));
        });

        lines.push([
            escCsv(periodTag),
            escCsv(`RESUMO CONSOLIDADO (Fluxo: R$ ${fmtNum(metrics.saldoFluxo)} | Entradas: R$ ${fmtNum(metrics.totalEntradas)} | Saidas: R$ ${fmtNum(metrics.totalSaidas)})`),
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
        a.download = `extrato_financeiro_${periodTag}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    },

    _setupGlobalAlertWatcher() {
        const handleAppVisibility = () => {
            const appView = document.getElementById('appView');
            const isVisible = Boolean(appView && !appView.classList.contains('hidden') && typeof app !== 'undefined' && app.token);

            if (isVisible && !this._appWasVisible) {
                this._appWasVisible = true;
                setTimeout(() => {
                    if (this._appWasVisible) this.checkPendingRecurrences(true);
                }, 2600);

                if (this._alertInterval) clearInterval(this._alertInterval);
                this._alertInterval = setInterval(() => {
                    if (document.hidden || !this._appWasVisible) return;
                    const modalAlreadyOpen = Boolean(document.getElementById('extratoDueNotificationModal'));
                    this.checkPendingRecurrences(!modalAlreadyOpen);
                }, 10 * 60 * 1000);
            } else if (!isVisible && this._appWasVisible) {
                this._appWasVisible = false;
                if (this._alertInterval) {
                    clearInterval(this._alertInterval);
                    this._alertInterval = null;
                }
                const pill = document.getElementById('extratoFloatingAlertPill');
                if (pill) pill.remove();
                const dueModal = document.getElementById('extratoDueNotificationModal');
                if (dueModal) dueModal.remove();
            }
        };

        const appView = document.getElementById('appView');
        if (appView && typeof MutationObserver !== 'undefined') {
            const observer = new MutationObserver(handleAppVisibility);
            observer.observe(appView, { attributes: true, attributeFilter: ['class'] });
        }

        document.addEventListener('visibilitychange', () => {
            if (!document.hidden && this._appWasVisible) {
                const elapsed = Date.now() - (this._lastPromptAt || 0);
                if (elapsed >= 10 * 60 * 1000 && !document.getElementById('extratoDueNotificationModal')) {
                    this.checkPendingRecurrences(true);
                }
            }
        });

        handleAppVisibility();
    }
};

document.addEventListener('DOMContentLoaded', () => {
    window.extrato._setupGlobalAlertWatcher();
});
