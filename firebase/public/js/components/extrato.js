window.extrato = {
    data: [],
    fluxoData: [],
    recurrences: [],
    serverToday: '',
    lastRenderedRows: [],
    lastMetrics: null,
    initialized: false,
    currentMonth: '', // YYYY-MM
    sortDir: 'desc',
    expandedFluxo: false,
    editingId: null,
    editingRecurrenceId: null,
    _loadSeq: 0,
    _saving: false,
    _respondingId: null,
    _alertInterval: null,
    _appWasVisible: false,
    _lastPromptAt: 0,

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
        await this.load({ promptDue: true });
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

    async load(opts = {}) {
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
            const [fluxoRes, extratoRes, recRes] = await Promise.all([
                app.apiRequest(`/api/fluxo?start_date=${startDate}&end_date=${endDate}&date_type=${encodeURIComponent(dateType)}`),
                app.apiRequest(`/api/extrato?start_date=${startDate}&end_date=${endDate}`),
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
                this.serverToday = rJson.today || '';
            }

            this.render();
            this._syncDueIndicators();

            if (opts.promptDue) {
                const dueItems = this._getDueRecurrences();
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

    _getDueRecurrences() {
        return (this.recurrences || []).filter(r => r && r.is_due);
    },

    // ==========================================
    // MONITOR GLOBAL DE VENCIMENTOS (RECORRÊNCIA FIXA)
    // ==========================================

    async checkPendingRecurrences(openModalIfDue = true) {
        if (typeof app === 'undefined' || !app.token) return;
        try {
            const res = await app.apiRequest('/api/extrato/recorrencias');
            if (!res.ok) return;
            const payload = await res.json();
            this.recurrences = Array.isArray(payload.items) ? payload.items : [];
            this.serverToday = payload.today || '';

            this._syncDueIndicators();

            const dueItems = this._getDueRecurrences();
            if (dueItems.length > 0 && openModalIfDue) {
                this.showDueNotificationModal();
            }
        } catch (e) {
            console.error('[Extrato Recorrências] Erro ao verificar vencimentos:', e);
        }
    },

    _syncDueIndicators() {
        const dueItems = this._getDueRecurrences();
        const totalFixed = (this.recurrences || []).length;

        // 1. Badge no botão "Recorrências Fixas" na tela de Extrato
        const badgeEl = document.getElementById('extratoFixedCountBadge');
        if (badgeEl) {
            if (dueItems.length > 0) {
                badgeEl.style.display = 'inline-block';
                badgeEl.style.background = 'var(--error-color)';
                badgeEl.style.color = '#fff';
                badgeEl.textContent = `${dueItems.length} vencida(s)`;
            } else if (totalFixed > 0) {
                badgeEl.style.display = 'inline-block';
                badgeEl.style.background = 'var(--bg-tertiary)';
                badgeEl.style.color = 'var(--text-primary)';
                badgeEl.textContent = String(totalFixed);
            } else {
                badgeEl.style.display = 'none';
            }
        }

        // 2. Banner de alerta dentro da aba Extrato Financeiro
        const bannerEl = document.getElementById('extratoPendingBanner');
        if (bannerEl) {
            if (dueItems.length === 0) {
                bannerEl.style.display = 'none';
                bannerEl.innerHTML = '';
            } else {
                bannerEl.style.display = 'block';
                const rowsHtml = dueItems.map(item => {
                    const isSaida = item.type !== 'entrada';
                    const questionText = isSaida ? 'Houve a retirada?' : 'Houve a entrada?';
                    const dateFormatted = item.next_due_date ? utils.formatDate(item.next_due_date) : '-';
                    const valColor = isSaida ? 'var(--error-color)' : 'var(--success-color)';
                    return `
                        <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap; padding: 0.75rem 1rem; background: var(--bg-card); border: 1px solid var(--border-color); border-left: 4px solid ${valColor}; border-radius: 8px; margin-top: 0.6rem;">
                            <div>
                                <div style="font-weight: 700; color: var(--text-primary);">
                                    ${app.escapeHtml(item.description || '')}
                                    <span style="margin-left: 0.5rem; color: ${valColor};">${isSaida ? '-' : '+'}${this.formatCurrency(item.amount)}</span>
                                </div>
                                <div style="font-size: 0.82rem; color: var(--text-muted); margin-top: 0.15rem;">
                                    Vencimento: <strong>${app.escapeHtml(dateFormatted)}</strong> • <strong style="color: var(--warning-color);">${questionText}</strong>
                                </div>
                            </div>
                            <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
                                <button type="button" class="btn btn-sm" style="background: var(--success-color); color: #fff; font-weight: 600;" onclick="extrato.respondRecurrence('${app.escapeHtml(String(item.id))}', 'confirm', '${app.escapeHtml(item.next_due_date || '')}')">✅ Confirmar</button>
                                <button type="button" class="btn btn-sm" style="background: var(--error-color); color: #fff; font-weight: 600;" onclick="extrato.respondRecurrence('${app.escapeHtml(String(item.id))}', 'deny', '${app.escapeHtml(item.next_due_date || '')}')">❌ Negar</button>
                            </div>
                        </div>
                    `;
                }).join('');

                bannerEl.innerHTML = `
                    <div style="background: rgba(245, 158, 11, 0.12); border: 1px solid var(--warning-color); border-radius: 10px; padding: 1rem 1.25rem;">
                        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem;">
                            <div style="font-weight: 700; color: var(--warning-color); font-size: 0.96rem;">
                                🔔 ${dueItems.length} recorrência(s) fixa(s) no vencimento aguardando confirmação ou negativa
                            </div>
                            <button type="button" class="btn btn-sm btn-secondary" onclick="extrato.showDueNotificationModal()">Abrir Notificação</button>
                        </div>
                        ${rowsHtml}
                    </div>
                `;
            }
        }

        // 3. Pílula flutuante global (visível em qualquer aba enquanto houver pendência não confirmada/negada)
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
            pill.innerHTML = `<span style="font-size: 1.05rem;">🔔</span> <span>${dueItems.length} retirada(s)/recorrência(s) no vencimento — <strong style="color: var(--warning-color); text-decoration: underline;">Confirmar ou Negar</strong></span>`;
        }
    },

    showDueNotificationModal() {
        const dueItems = this._getDueRecurrences();
        const existing = document.getElementById('extratoDueNotificationModal');
        if (dueItems.length === 0) {
            if (existing) existing.remove();
            return;
        }

        this._lastPromptAt = Date.now();
        if (existing) existing.remove();

        const itemsHtml = dueItems.map(item => {
            const isSaida = item.type !== 'entrada';
            const badgeBg = isSaida ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)';
            const badgeColor = isSaida ? 'var(--error-color)' : 'var(--success-color)';
            const badgeLabel = isSaida ? 'Saída / Retirada 🔽' : 'Entrada 🔼';
            const dateFormatted = item.next_due_date ? utils.formatDate(item.next_due_date) : '-';
            const isToday = this.serverToday && item.next_due_date === this.serverToday;
            const dueTag = isToday
                ? '<span style="color: var(--warning-color); font-weight: 700;">Vence HOJE</span>'
                : `<span style="color: var(--error-color); font-weight: 700;">Vencido em ${app.escapeHtml(dateFormatted)}</span>`;
            const question = isSaida
                ? 'Houve a retirada referente a este vencimento?'
                : 'Houve a entrada referente a este vencimento?';
            const confirmLabel = isSaida ? '✅ Sim, houve a retirada' : '✅ Sim, houve a entrada';
            const denyLabel = isSaida ? '❌ Não houve retirada (Negar)' : '❌ Não houve entrada (Negar)';

            return `
                <div style="background: var(--bg-secondary); border: 1px solid var(--border-color); border-left: 4px solid ${badgeColor}; border-radius: 10px; padding: 1rem; margin-bottom: 0.85rem;">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; flex-wrap: wrap;">
                        <div>
                            <span style="display: inline-block; font-size: 0.72rem; font-weight: 700; text-transform: uppercase; padding: 0.18rem 0.5rem; border-radius: 4px; background: ${badgeBg}; color: ${badgeColor}; margin-bottom: 0.35rem;">${badgeLabel}</span>
                            <div style="font-size: 1.02rem; font-weight: 700; color: var(--text-primary);">${app.escapeHtml(item.description || '')}</div>
                        </div>
                        <div style="text-align: right;">
                            <div style="font-size: 1.15rem; font-weight: 800; color: ${badgeColor};">${isSaida ? '-' : '+'}${this.formatCurrency(item.amount)}</div>
                            <div style="font-size: 0.78rem; margin-top: 0.15rem;">${dueTag} (${app.escapeHtml(dateFormatted)})</div>
                        </div>
                    </div>
                    <div style="margin-top: 0.75rem; padding-top: 0.65rem; border-top: 1px dashed var(--border-color); display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap;">
                        <span style="font-size: 0.88rem; font-weight: 600; color: var(--text-secondary);">${question}</span>
                        <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
                            <button type="button" class="btn btn-sm" style="background: var(--success-color); color: #fff; font-weight: 600; padding: 0.45rem 0.85rem;" onclick="extrato.respondRecurrence('${app.escapeHtml(String(item.id))}', 'confirm', '${app.escapeHtml(item.next_due_date || '')}')">${confirmLabel}</button>
                            <button type="button" class="btn btn-sm" style="background: var(--error-color); color: #fff; font-weight: 600; padding: 0.45rem 0.85rem;" onclick="extrato.respondRecurrence('${app.escapeHtml(String(item.id))}', 'deny', '${app.escapeHtml(item.next_due_date || '')}')">${denyLabel}</button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        const modalHtml = `
            <div id="extratoDueNotificationModal" class="modal active" style="display: flex; position: fixed; z-index: 1050; left: 0; top: 0; width: 100%; height: 100%; overflow: auto; background-color: rgba(0,0,0,0.68); justify-content: center; align-items: center;">
                <div class="modal-content card" style="width: 560px; max-width: 94%; max-height: 88vh; display: flex; flex-direction: column; background: var(--bg-card); padding: 1.75rem; border-radius: 12px; border: 1px solid var(--warning-color); position: relative; box-shadow: 0 16px 48px rgba(0,0,0,0.5);">
                    <span onclick="document.getElementById('extratoDueNotificationModal').remove()" style="position: absolute; right: 16px; top: 12px; font-size: 24px; cursor: pointer; color: var(--text-muted);" title="Lembrar depois">&times;</span>
                    <h3 style="margin: 0 0 0.35rem 0; color: var(--warning-color); display: flex; align-items: center; gap: 0.5rem;">🔔 Confirmação de Recorrência Fixa</h3>
                    <p style="margin: 0 0 1rem 0; font-size: 0.88rem; color: var(--text-secondary);">
                        Chegou a data de vencimento do(s) lançamento(s) fixo(s) abaixo. Confirme para lançar no Extrato Financeiro ou negue caso não tenha ocorrido neste mês:
                    </p>
                    <div style="overflow-y: auto; flex: 1; padding-right: 0.2rem;">
                        ${itemsHtml}
                    </div>
                    <div style="margin-top: 0.75rem; padding-top: 0.75rem; border-top: 1px solid var(--border-color); display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap;">
                        <span style="font-size: 0.78rem; color: var(--text-muted);">Enquanto não confirmar ou negar, o lembrete permanecerá ativo.</span>
                        <button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('extratoDueNotificationModal').remove()">⏳ Lembrar Depois</button>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
    },

    async respondRecurrence(id, decision, expectedDueDate) {
        if (this._respondingId) return;
        const rec = (this.recurrences || []).find(r => String(r.id) === String(id));
        const desc = rec ? rec.description : 'este lançamento';

        if (decision === 'deny') {
            if (!confirm(`Confirmar que NÃO houve retirada/movimentação de "${desc}" no vencimento ${expectedDueDate ? utils.formatDate(expectedDueDate) : ''}?\n\nNenhum valor será descontado neste mês e o próximo alerta ficará para o mês seguinte.`)) {
                return;
            }
        }

        this._respondingId = id;
        try {
            const res = await app.apiRequest(`/api/extrato/recorrencias/${id}/responder`, {
                method: 'POST',
                body: JSON.stringify({ decision, expected_due_date: expectedDueDate || undefined })
            });
            const data = await res.json();
            if (!res.ok) {
                alert(data.error || 'Erro ao registrar resposta da recorrência.');
                await this.checkPendingRecurrences(false);
                return;
            }

            // Recarregar estado completo (se a aba Extrato estiver inicializada, atualiza extrato + recorrências)
            const extratoView = document.getElementById('extratoFinanceiroView');
            const isExtratoVisible = extratoView && !extratoView.classList.contains('hidden');

            if (isExtratoVisible) {
                await this.load({ promptDue: false });
            } else {
                await this.checkPendingRecurrences(false);
            }

            // Se ainda restarem vencimentos pendentes, atualiza o modal aberto; caso contrário, fecha
            const remainingDue = this._getDueRecurrences();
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
            console.error('Erro ao responder recorrência:', e);
            alert('Erro de conexão ao responder recorrência fixa.');
        } finally {
            this._respondingId = null;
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
                        <button type="button" class="btn btn-sm" style="background: var(--success-color); color: #fff;" onclick="extrato.respondRecurrence('${app.escapeHtml(String(item.id))}', 'confirm', '${app.escapeHtml(item.next_due_date || '')}')" title="Confirmar movimentação deste mês">✅ Confirmar</button>
                        <button type="button" class="btn btn-sm" style="background: var(--error-color); color: #fff;" onclick="extrato.respondRecurrence('${app.escapeHtml(String(item.id))}', 'deny', '${app.escapeHtml(item.next_due_date || '')}')" title="Negar movimentação neste mês">❌ Negar</button>
                    `
                    : '';

                return `
                    <div style="background: var(--bg-secondary); border: 1px solid var(--border-color); border-left: 4px solid ${color}; border-radius: 8px; padding: 0.85rem 1rem; margin-bottom: 0.65rem; display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap;">
                        <div style="flex: 1; min-width: 210px;">
                            <div style="font-weight: 700; color: var(--text-primary);">
                                ${app.escapeHtml(item.description || '')}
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
    // RENDERIZAÇÃO DO EXTRATO DO MÊS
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
            subSaldoFinal.textContent = 'Fluxo + Entradas − Saídas';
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

            const isFromFixed = item.recurrence_group && String(item.recurrence_group).startsWith('fixa_');
            const fixedTag = isFromFixed
                ? ` <span style="font-size: 0.7rem; padding: 0.1rem 0.4rem; border-radius: 4px; background: rgba(99, 102, 241, 0.16); color: var(--primary-light); font-weight: 600;">🔁 Fixa</span>`
                : '';

            const authorMeta = item.created_by
                ? `<div style="font-size: 0.74rem; color: var(--text-muted); margin-top: 0.15rem;">Por: ${app.escapeHtml(item.created_by)}${item.updated_by ? ` • Editado por: ${app.escapeHtml(item.updated_by)}` : ''}</div>`
                : '';

            tr.innerHTML = `
                <td style="text-align: center; white-space: nowrap;">${app.escapeHtml(dateStr)}</td>
                <td style="word-break: break-word;">
                    <div>${app.escapeHtml(item.description || '-')}${fixedTag}</div>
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

        const recVal = recSel ? recSel.value : 'unica';
        const typeVal = typeSel ? typeSel.value : 'saida';

        if (instWrap) instWrap.style.display = recVal === 'mensal' ? 'block' : 'none';
        if (fixedHint) {
            fixedHint.style.display = recVal === 'fixa' ? 'block' : 'none';
            fixedHint.textContent = typeVal === 'saida'
                ? '🔔 Sempre que chegar o dia do vencimento, o sistema notificará questionando se houve a retirada até você confirmar ou negar.'
                : '🔔 Sempre que chegar o dia do vencimento, o sistema notificará questionando se houve a entrada até você confirmar ou negar.';
        }
        if (dateLabel) {
            if (this.editingRecurrenceId) {
                dateLabel.textContent = 'Próximo Vencimento';
            } else if (recVal === 'fixa') {
                dateLabel.textContent = 'Data do 1º Vencimento';
            } else {
                dateLabel.textContent = 'Data';
            }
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

                    <div class="input-group" id="extratoRecurrenceGroup" style="margin-bottom: 1rem; ${(isEditTx || isEditRec) ? 'display: none;' : ''}">
                        <label style="display: block; margin-bottom: 0.45rem; color: var(--text-secondary);">Recorrência</label>
                        <select id="extratoNewRecurrence" class="form-control" onchange="extrato.onModalRecurrenceChange()" style="${inputStyle}">
                            <option value="unica">Única (Lançamento avulso)</option>
                            <option value="fixa">Fixa (Notificar no vencimento até confirmar/negar)</option>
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
                        <label style="display: block; margin-bottom: 0.45rem; color: var(--text-secondary);">Descrição</label>
                        <input type="text" id="extratoNewDesc" class="form-control" placeholder="Ex: Retirada mensal, Aluguel, Reposição..." style="${inputStyle}">
                    </div>

                    <div class="input-group" style="margin-bottom: 1.5rem;">
                        <label style="display: block; margin-bottom: 0.45rem; color: var(--text-secondary);">Valor (R$)</label>
                        <input type="number" id="extratoNewAmount" step="0.01" min="0.01" class="form-control" placeholder="0,00" style="${inputStyle}">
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
            document.getElementById('extratoNewDate').value = item.date || '';
            document.getElementById('extratoNewDesc').value = item.description || '';
            document.getElementById('extratoNewAmount').value = parseFloat(item.amount) || '';
        } else if (isEditRec) {
            document.getElementById('extratoNewType').value = recurrenceRule.type || 'saida';
            document.getElementById('extratoNewRecurrence').value = 'fixa';
            document.getElementById('extratoNewDate').value = recurrenceRule.next_due_date || '';
            document.getElementById('extratoNewDesc').value = recurrenceRule.description || '';
            document.getElementById('extratoNewAmount').value = parseFloat(recurrenceRule.amount) || '';
        } else {
            document.getElementById('extratoNewType').value = defaultRecurrence === 'fixa' ? 'saida' : 'entrada';
            document.getElementById('extratoNewRecurrence').value = defaultRecurrence || 'unica';
            const now = new Date();
            const todayMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
            const selectedMonth = (document.getElementById('extratoFilterMonth') && document.getElementById('extratoFilterMonth').value) || this.currentMonth || todayMonth;
            const defaultDate = selectedMonth === todayMonth
                ? `${todayMonth}-${String(now.getDate()).padStart(2, '0')}`
                : `${selectedMonth}-01`;
            document.getElementById('extratoNewDate').value = defaultDate;
        }

        this.onModalRecurrenceChange();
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
            const isEditTx = !!this.editingId;
            const isEditRec = !!this.editingRecurrenceId;

            let url = '/api/extrato';
            let method = 'POST';
            let payload = { type, date, description, amount: amountRaw, recurrence, installments };

            if (isEditTx) {
                url = `/api/extrato/${this.editingId}`;
                method = 'PUT';
                payload = { type, date, description, amount: amountRaw };
            } else if (isEditRec) {
                url = `/api/extrato/recorrencias/${this.editingRecurrenceId}`;
                method = 'PUT';
                payload = { type, next_due_date: date, description, amount: amountRaw };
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

                // Se já estiver vencida hoje/antes, abre imediatamente a pergunta de confirmação/negativa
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
    },

    _setupGlobalAlertWatcher() {
        const handleAppVisibility = () => {
            const appView = document.getElementById('appView');
            const isVisible = Boolean(appView && !appView.classList.contains('hidden') && typeof app !== 'undefined' && app.token);

            if (isVisible && !this._appWasVisible) {
                this._appWasVisible = true;
                // Verificar vencimentos de recorrências fixas logo após login / abertura do sistema
                setTimeout(() => {
                    if (this._appWasVisible) this.checkPendingRecurrences(true);
                }, 2600);

                if (this._alertInterval) clearInterval(this._alertInterval);
                // Re-notificar a cada 10 minutos enquanto houver recorrência vencida sem confirmar ou negar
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
                // Se o usuário voltou para a aba após mais de 10 minutos e há itens pendentes, relembra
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
