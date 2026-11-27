const calendario = {
    data: [],
    initialized: false,
    editingId: null,
    currentMonth: new Date().getMonth(),
    currentYear: new Date().getFullYear(),
    itemRowCounter: 0,

    TYPE_VALUES: {
        '2': 200,
        '5': 300,
        '10': 300,
        'bloco': 250,
        'moedas': 50,
        'moedas_miudas': 10
    },

    async copyBankRequest() {
        const withdrawal_date = document.getElementById('calendarioModalWithdrawalDate').value;
        const totalText = document.getElementById('calendarioModalTotal').textContent.trim();
        
        const container = document.getElementById('calendarioModalItems');
        const rows = container.querySelectorAll('[id^="calItemRow_"]');
        const items = [];

        rows.forEach(row => {
            const typeSelect = row.querySelector('.cal-item-type');
            const typeLabel = typeSelect.options[typeSelect.selectedIndex].text;
            const subtotalSpan = row.querySelector('.cal-item-subtotal');
            const valueText = subtotalSpan ? subtotalSpan.textContent.trim() : 'R$ 0,00';
            const qty = parseInt(row.querySelector('.cal-item-qty').value) || 0;
            
            if (typeSelect.value && qty > 0) {
                items.push(`${typeLabel} = ${valueText}`);
            }
        });

        let formattedDate = withdrawal_date;
        if (formattedDate) {
            const [y, m, d] = formattedDate.split('-');
            formattedDate = `${d}/${m}/${y}`;
        } else {
            formattedDate = '[DATA NÃO DEFINIDA]';
        }

        const itemsStr = items.length > 0 ? items.join('\n') : '[NENHUM ITEM DEFINIDO]';

        const template = `Bom dia pessoal, peço por gentileza que essa solicitação seja encaminhada por vocês para agência 3139-9 (Halfred- JF)

Prezado (a), venho por meio deste solicitar troco a quantia total será de "${totalText}" reais. Sendo dividido da seguinte forma:

"${itemsStr}"

-> A retirada do troco seria para "${formattedDate}"

Dados bancários
BANCO: 001
AGÊNCIA: 3139-9
CONTA: 58314-6
CHAVE J: JG 146465
CNPJ : 28947845000108
NOME: LM INGRESSOS LTDA

Grato pela atenção`;

        try {
            const modalTa = document.getElementById('calendarioModalBankRequestText'); const finalTemplate = (modalTa && modalTa.value && modalTa.value.trim()) ? modalTa.value : template;
            await navigator.clipboard.writeText(finalTemplate);
            utils.showToast('Solicitação copiada para a área de transferência!', 'success');
        } catch (err) {
            console.error('Falha ao copiar:', err);
            // Fallback usando textarea
            const textArea = document.createElement("textarea");
            textArea.value = (typeof finalTemplate !== 'undefined' ? finalTemplate : template);
            document.body.appendChild(textArea);
            textArea.select();
            try {
                document.execCommand('copy');
                utils.showToast('Solicitação copiada para a área de transferência!', 'success');
            } catch (err2) {
                utils.showToast('Erro ao copiar o texto. O navegador pode estar bloqueando.', 'error');
            }
            document.body.removeChild(textArea);
        }
    },

    TYPE_LABELS: {
        '2': 'Nota 2 reais (R$ 200)',
        '5': 'Nota 5 reais (R$ 300)',
        '10': 'Nota 10 reais (R$ 300)',
        'bloco': 'Bloco (R$ 250)',
        'moedas': 'Moedas ( 1 ou 0,50 centavos) (R$ 50)',
        'moedas_miudas': 'Moedas ( 10 ou 0,05 centavos) (R$ 10)'
    },

    TEXT_MAPPING: {
        '2': 'Nota 2 reais',
        '5': 'Nota 5 reais',
        '10': 'Nota 10 reais',
        'bloco': 'Bloco',
        'moedas': 'Moedas ( 1 ou 0,50 centavos)',
        'moedas_miudas': 'Moedas ( 10 ou 0,05 centavos)'
    },

    init() {
        if (!this.initialized) {
            this.initialized = true;
        }
        this.loadData();
    },

    async loadData() {
        try {
            const params = new URLSearchParams();
            params.append('month', this.currentMonth + 1);
            params.append('year', this.currentYear);
            params.append('include_all', '1');

            const statusFilter = document.getElementById('calendarioFilterStatus');
            if (statusFilter && statusFilter.value !== 'todos') {
                params.append('status', statusFilter.value);
            }

            const response = await app.apiRequest(`/api/calendario?${params.toString()}`);
            if (response.ok) {
                this.data = await response.json();
                this.render();
            } else {
                const err = await response.json();
                utils.showError('calendarioError', err.error || 'Erro ao carregar dados');
            }
        } catch (error) {
            console.error('Erro ao carregar calendário:', error);
            utils.showError('calendarioError', 'Erro de conexão ao carregar calendário');
        }
    },

    render() {
        this.renderCalendarGrid();
        this.renderTable();
        this.renderSummary();
    },

    renderSummary() {
        const summaryEl = document.getElementById('calendarioSummary');
        if (!summaryEl) return;

        const pendentes = this.data.filter(d => d.status === 'pendente');
        const provisionados = this.data.filter(d => d.status === 'provisionado');
        const sacados = this.data.filter(d => d.status === 'sacado');
        const naoRealizados = this.data.filter(d => d.status === 'nao_realizado');

        const totalPendente = pendentes.reduce((s, d) => s + (d.total_value || 0), 0);
        const totalProvisionado = provisionados.reduce((s, d) => s + (d.total_value || 0), 0);
        const totalSacado = sacados.reduce((s, d) => s + (d.total_value || 0), 0);
        const totalNaoRealizado = naoRealizados.reduce((s, d) => s + (d.total_value || 0), 0);

        summaryEl.innerHTML = `
            <div style="display: flex; gap: 1rem; flex-wrap: wrap;">
                <div style="flex: 1; min-width: 170px; padding: 1rem; background: rgba(241, 196, 15, 0.1); border-left: 4px solid var(--warning-color); border-radius: 8px;">
                    <div style="font-size: 0.85rem; color: var(--text-muted);">Pendentes</div>
                    <div style="font-size: 1.5rem; font-weight: 700; color: var(--warning-color);">${pendentes.length}</div>
                    <div style="font-size: 0.85rem; color: var(--text-muted);">${this.formatCurrency(totalPendente)}</div>
                </div>
                <div style="flex: 1; min-width: 170px; padding: 1rem; background: rgba(52, 152, 219, 0.1); border-left: 4px solid var(--primary); border-radius: 8px;">
                    <div style="font-size: 0.85rem; color: var(--text-muted);">Provisionados</div>
                    <div style="font-size: 1.5rem; font-weight: 700; color: var(--primary);">${provisionados.length}</div>
                    <div style="font-size: 0.85rem; color: var(--text-muted);">${this.formatCurrency(totalProvisionado)}</div>
                </div>
                <div style="flex: 1; min-width: 170px; padding: 1rem; background: rgba(46, 204, 113, 0.1); border-left: 4px solid var(--success-color); border-radius: 8px;">
                    <div style="font-size: 0.85rem; color: var(--text-muted);">Sacados</div>
                    <div style="font-size: 1.5rem; font-weight: 700; color: var(--success-color);">${sacados.length}</div>
                    <div style="font-size: 0.85rem; color: var(--text-muted);">${this.formatCurrency(totalSacado)}</div>
                </div>
                <div style="flex: 1; min-width: 170px; padding: 1rem; background: rgba(239, 68, 68, 0.1); border-left: 4px solid var(--error-color); border-radius: 8px;">
                    <div style="font-size: 0.85rem; color: var(--text-muted);">Não Realizados</div>
                    <div style="font-size: 1.5rem; font-weight: 700; color: var(--error-color);">${naoRealizados.length}</div>
                    <div style="font-size: 0.85rem; color: var(--text-muted);">${this.formatCurrency(totalNaoRealizado)}</div>
                </div>
            </div>
        `;
    },

    renderCalendarGrid() {
        const grid = document.getElementById('calendarioGrid');
        if (!grid) return;

        const year = this.currentYear;
        const month = this.currentMonth;
        const firstDay = new Date(year, month, 1);
        const lastDay = new Date(year, month + 1, 0);
        const daysInMonth = lastDay.getDate();

        // Dia da semana do primeiro dia (0=Dom, 1=Seg, ..., 6=Sáb)
        let startDow = firstDay.getDay();
        // Converter para início na segunda-feira (0=Seg, ..., 6=Dom)
        startDow = startDow === 0 ? 6 : startDow - 1;

        const monthNames = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
                           'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

        // Atualizar label do mês
        const monthLabel = document.getElementById('calendarioMonthLabel');
        if (monthLabel) monthLabel.textContent = `${monthNames[month]} ${year}`;

        // Agrupar provisões por dia
        const provisionsByDay = {};
        // Agrupar por dia: provisões e saques
        this.data.forEach(p => {
            // Data de provisionamento
            const d = new Date(p.date + 'T00:00:00');
            if (d.getMonth() === month && d.getFullYear() === year) {
                const day = d.getDate();
                if (!provisionsByDay[day]) provisionsByDay[day] = [];
                provisionsByDay[day].push({ ...p, _calType: 'prov' });
            }
            // Data de saque
            if (p.withdrawal_date) {
                const dw = new Date(p.withdrawal_date + 'T00:00:00');
                if (dw.getMonth() === month && dw.getFullYear() === year) {
                    const dayW = dw.getDate();
                    if (!provisionsByDay[dayW]) provisionsByDay[dayW] = [];
                    provisionsByDay[dayW].push({ ...p, _calType: 'saque' });
                }
            }
        });

        const today = new Date();
        const isCurrentMonth = today.getMonth() === month && today.getFullYear() === year;
        const todayDate = today.getDate();

        let html = `
            <div style="display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; font-size: 0.85rem;">
                <div style="text-align: center; padding: 0.5rem; font-weight: 700; color: var(--text-muted); font-size: 0.75rem;">SEG</div>
                <div style="text-align: center; padding: 0.5rem; font-weight: 700; color: var(--text-muted); font-size: 0.75rem;">TER</div>
                <div style="text-align: center; padding: 0.5rem; font-weight: 700; color: var(--text-muted); font-size: 0.75rem;">QUA</div>
                <div style="text-align: center; padding: 0.5rem; font-weight: 700; color: var(--text-muted); font-size: 0.75rem;">QUI</div>
                <div style="text-align: center; padding: 0.5rem; font-weight: 700; color: var(--text-muted); font-size: 0.75rem;">SEX</div>
                <div style="text-align: center; padding: 0.5rem; font-weight: 700; color: var(--text-muted); font-size: 0.75rem;">SÁB</div>
                <div style="text-align: center; padding: 0.5rem; font-weight: 700; color: var(--text-muted); font-size: 0.75rem;">DOM</div>
        `;

        // Preencher dias vazios antes do início do mês
        for (let i = 0; i < startDow; i++) {
            html += `<div style="padding: 0.5rem; min-height: 60px; background: var(--bg-secondary); border-radius: 4px; opacity: 0.3;"></div>`;
        }

        // Dias do mês
        for (let day = 1; day <= daysInMonth; day++) {
            const provisions = provisionsByDay[day] || [];
            const isToday = isCurrentMonth && day === todayDate;
            const hasProvisions = provisions.length > 0;

            let dayBg = 'var(--bg-card)';
            let dayBorder = '1px solid var(--border-color)';
            if (isToday) {
                dayBorder = '2px solid var(--primary)';
                dayBg = 'rgba(52, 152, 219, 0.05)';
            }

            let badgesHtml = '';
            if (hasProvisions) {
                provisions.forEach(p => {
                    let color, icon, label;
                    if (p._calType === 'saque') {
                        if (p.status === 'nao_realizado') {
                            color = '#ef4444';
                            icon = '🚫';
                            label = 'Saque Não Realiz.';
                        } else {
                            // Badge de saque - roxo
                            color = '#9b59b6';
                            icon = '🏦';
                            label = 'Saque';
                        }
                    } else {
                        // Badge de provisionamento
                        if (p.status === 'sacado') { color = 'var(--success-color)'; icon = '✅'; label = 'Concluído'; }
                        else if (p.status === 'nao_realizado') { color = '#ef4444'; icon = '🚫'; label = 'Não Realiz.'; }
                        else if (p.status === 'provisionado') { color = 'var(--primary)'; icon = '📋'; label = 'Prov.'; }
                        else { color = 'var(--warning-color)'; icon = '⏳'; label = 'Pendente'; }
                    }

                    badgesHtml += `<div style="font-size: 0.6rem; background: ${color}22; color: ${color}; padding: 1px 4px; border-radius: 3px; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; border: 1px solid ${color}44;" onclick="event.stopPropagation(); calendario.scrollToEntry('${p.id}')" title="${label} - ${app.escapeHtml(p.description || '')}">${icon} ${label}</div>`;
                });
            }

            html += `
                <div style="padding: 0.4rem; min-height: 60px; background: ${dayBg}; border: ${dayBorder}; border-radius: 6px; cursor: pointer; transition: all 0.15s ease; position: relative;" 
                     onmouseover="this.style.background='var(--bg-surface)'" 
                     onmouseout="this.style.background='${dayBg}'"
                     onclick="calendario.openCreateModal('${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}')">
                    <div style="font-weight: ${isToday ? '700' : '500'}; color: ${isToday ? 'var(--primary)' : 'var(--text-primary)'}; font-size: 0.85rem;">${day}</div>
                    ${badgesHtml}
                </div>
            `;
        }

        // Preencher dias restantes
        const totalCells = startDow + daysInMonth;
        const remaining = totalCells % 7 === 0 ? 0 : 7 - (totalCells % 7);
        for (let i = 0; i < remaining; i++) {
            html += `<div style="padding: 0.5rem; min-height: 60px; background: var(--bg-secondary); border-radius: 4px; opacity: 0.3;"></div>`;
        }

        html += '</div>';
        grid.innerHTML = html;
    },

    renderTable() {
        const tbody = document.getElementById('calendarioTableBody');
        if (!tbody) return;

        if (this.data.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted" style="padding: 2rem;">Nenhuma provisão encontrada para este período</td></tr>`;
            return;
        }

        // Ordenar por data
        const sorted = [...this.data].sort((a, b) => a.date.localeCompare(b.date));

        let html = '';
        sorted.forEach(p => {
            let statusColor, statusText, statusIcon;
            switch (p.status) {
                case 'pendente':
                    statusColor = 'var(--warning-color)'; statusText = 'Pendente'; statusIcon = '⏳'; break;
                case 'provisionado':
                    statusColor = 'var(--primary)'; statusText = 'Provisionado'; statusIcon = '📋'; break;
                case 'sacado':
                    statusColor = 'var(--success-color)'; statusText = 'Sacado'; statusIcon = '✅'; break;
                case 'nao_realizado':
                    statusColor = 'var(--error-color)'; statusText = 'Saque Não Realizado'; statusIcon = '🚫'; break;
                default:
                    statusColor = 'var(--text-muted)'; statusText = app.escapeHtml(p.status); statusIcon = '❓';
            }

            const sourceIcon = p.source === 'import' ? '📥' : '✏️';

            // Formatar data provisionamento
            const [y, m, d] = p.date.split('-');
            const dateFormatted = `${d}/${m}/${y}`;
            const dayOfWeek = new Date(p.date + 'T00:00:00').toLocaleDateString('pt-BR', { weekday: 'short' });

            // Formatar data saque
            let withdrawalFormatted = '<span class="text-muted">-</span>';
            let withdrawalDow = '';
            if (p.withdrawal_date) {
                const [yw, mw, dw] = p.withdrawal_date.split('-');
                withdrawalFormatted = `${dw}/${mw}/${yw}`;
                withdrawalDow = new Date(p.withdrawal_date + 'T00:00:00').toLocaleDateString('pt-BR', { weekday: 'short' });
            }

            const provVal = parseFloat(p.total_value) || 0;
            const withdrawnVal = parseFloat(p.withdrawn_value) || 0;
            let valueBadgeHtml = '';
            if (p.status === 'sacado' && withdrawnVal > 0) {
                const diverged = p.value_matched_provision === false && provVal > 0 && Math.abs(withdrawnVal - provVal) >= 0.01;
                valueBadgeHtml = `<div style="margin-top: 0.2rem; font-size: 0.78rem; color: var(--success-color); font-weight: 600;">💰 Saque Troco: ${this.formatCurrency(withdrawnVal)}${diverged ? ` <span style="color: var(--warning-color); font-weight: 500;">(Prov.: ${this.formatCurrency(provVal)})</span>` : ''}</div>`;
            } else if (provVal > 0) {
                valueBadgeHtml = `<div style="margin-top: 0.2rem; font-size: 0.78rem; color: var(--text-muted);">Provisionado: <strong>${this.formatCurrency(provVal)}</strong></div>`;
            }

            html += `
                <tr id="calendario-entry-${p.id}" style="border-left: 4px solid ${statusColor};">
                    <td style="text-align: center; white-space: nowrap;">
                        <strong>${dateFormatted}</strong><br>
                        <small class="text-muted">${dayOfWeek}</small>
                    </td>
                    <td style="text-align: center; white-space: nowrap;">
                        ${p.withdrawal_date ? `<strong>${withdrawalFormatted}</strong><br><small class="text-muted">${withdrawalDow}</small>` : withdrawalFormatted}
                    </td>
                    <td>
                        <strong>${app.escapeHtml(p.description || '-')}</strong>
                        ${valueBadgeHtml}
                        ${p.notes ? `<br><small class="text-muted">${app.escapeHtml(p.notes)}</small>` : ''}
                    </td>
                    <td style="text-align: center;">
                        <span style="color: ${statusColor}; font-weight: 600; font-size: 0.85rem;">${statusIcon} ${statusText}</span>
                    </td>
                    <td style="text-align: center;">
                        <small class="text-muted">${sourceIcon} ${app.escapeHtml(p.created_by_username || '-')}</small>
                    </td>
                    <td style="text-align: center; white-space: nowrap;">
                        ${this._renderActionButtons(p)}
                    </td>
                </tr>
            `;
        });

        tbody.innerHTML = html;
    },

    _renderActionButtons(p) {
        let html = '';

        // Botão de avançar status
        if (p.status === 'pendente') {
            html += `<button class="btn btn-info" style="padding: 0.2rem 0.5rem; font-size: 0.8rem;" onclick="calendario.updateStatus('${p.id}', 'provisionado')" title="Marcar como Provisionado">📋 Provisionar</button> `;
        } else if (p.status === 'provisionado') {
            html += `<button class="btn btn-success" style="padding: 0.2rem 0.5rem; font-size: 0.8rem;" onclick="calendario.openSaqueConfirmModal('${p.id}')" title="Confirmar Saque e lançar Saque Troco">✅ Sacar</button> `;
        }

        // Editar
        html += `<button class="btn btn-secondary" style="padding: 0.2rem 0.4rem; margin-right: 4px;" onclick="calendario.copySolicitation('${p.id}')" title="Copiar Solicitação">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
        </button>`;

        html += `<button class="btn btn-secondary" style="padding: 0.2rem 0.4rem;" onclick="calendario.openEditModal('${p.id}')" title="Editar">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
        </button> `;

        // Excluir
        html += `<button class="btn btn-error" style="padding: 0.2rem 0.4rem;" onclick="calendario.deleteEntry('${p.id}')" title="Excluir">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
        </button>`;

        // Voltar status
        if (p.status !== 'pendente') {
            const prevStatus = (p.status === 'sacado' || p.status === 'nao_realizado') ? 'provisionado' : 'pendente';
            html += ` <button class="btn btn-warning" style="padding: 0.2rem 0.4rem; font-size: 0.75rem;" onclick="calendario.updateStatus('${p.id}', '${prevStatus}')" title="Voltar status">↩</button>`;
        }

        return html;
    },

    // === Navegação de meses ===
    prevMonth() {
        this.currentMonth--;
        if (this.currentMonth < 0) {
            this.currentMonth = 11;
            this.currentYear--;
        }
        this.loadData();
    },

    nextMonth() {
        this.currentMonth++;
        if (this.currentMonth > 11) {
            this.currentMonth = 0;
            this.currentYear++;
        }
        this.loadData();
    },

    goToToday() {
        const now = new Date();
        this.currentMonth = now.getMonth();
        this.currentYear = now.getFullYear();
        this.loadData();
    },

    scrollToEntry(id) {
        const el = document.getElementById(`calendario-entry-${id}`);
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.style.transition = 'background 0.3s ease';
            el.style.background = 'rgba(52, 152, 219, 0.15)';
            setTimeout(() => { el.style.background = ''; }, 2000);
        }
    },

    _localDateStr(d) {
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    },

    // === Modal Criar/Editar ===
    // === Clonagem de Provisão ===
    async openCloneModal() {
        const modal = document.getElementById('calendarioCloneModal');
        const select = document.getElementById('calendarioCloneSelect');
        modal.style.display = 'flex';
        select.innerHTML = '<option value="">Carregando...</option>';
        try {
            const d = new Date();
            d.setMonth(d.getMonth() - 3);
            const start_date = this._localDateStr(d);
            const today = this._localDateStr(new Date());
            const response = await app.apiRequest(`/api/calendario?start_date=${start_date}&end_date=${today}&include_all=1`);
            
            if (response.ok) {
                this.cloneData = await response.json();
                if (this.cloneData.length === 0) {
                    select.innerHTML = '<option value="">Nenhuma provisão nos últimos 90 dias</option>';
                } else {
                    select.innerHTML = '<option value="">-- Selecione --</option>';
                    this.cloneData.sort((a,b) => new Date((b.date || '') + 'T00:00:00') - new Date((a.date || '') + 'T00:00:00')).forEach(p => {
                        const opt = document.createElement('option');
                        opt.value = p.id;
                        const desc = p.description ? ` - ${p.description}` : '';
                        opt.textContent = `${this.formatDate(p.date)}${desc} (R$ ${this.formatCurrency(p.total_value || 0)})`;
                        select.appendChild(opt);
                    });
                }
            } else {
                select.innerHTML = '<option value="">Erro ao carregar provisões</option>';
            }
        } catch (err) {
            console.error(err);
            select.innerHTML = '<option value="">Erro de conexão</option>';
        }
    },

    closeCloneModal() {
        document.getElementById('calendarioCloneModal').style.display = 'none';
    },

    confirmClone() {
        const select = document.getElementById('calendarioCloneSelect');
        const id = select.value;
        if (!id) return utils.showToast('Selecione uma provisão para clonar', 'warning');
        
        const p = (this.cloneData || []).find(x => String(x.id) === String(id));
        if (!p) return;
        
        this.closeCloneModal();
        
        // Preencher APENAS descrição, notas e itens (preservando as datas já selecionadas no modal)
        document.getElementById('calendarioModalDescription').value = p.description ? `${p.description} (Clone)` : '';
        document.getElementById('calendarioModalNotes').value = p.notes || '';
        
        const container = document.getElementById('calendarioModalItems');
        container.innerHTML = '';
        this.itemRowCounter = 0;
        
        if (p.items && p.items.length > 0) {
            p.items.forEach(item => {
                this.addItemRow(item.type, item.qty);
            });
        }
        
        this.updateModalTotal();
    },

    openCreateModal(dateStr) {
        this.editingId = null;
        this.itemRowCounter = 0;

        document.getElementById('calendarioModalTitle').textContent = 'Nova Provisão';
        document.getElementById('calendarioModalDate').value = dateStr || '';
        document.getElementById('calendarioModalWithdrawalDate').value = '';
        document.getElementById('calendarioModalDescription').value = '';
        document.getElementById('calendarioModalNotes').value = '';
        document.getElementById('calendarioModalItems').innerHTML = '';
        document.getElementById('calendarioModalTotal').textContent = 'R$ 0,00';

        this.addItemRow();
        document.getElementById('calendarioModal').classList.add('active');
    },

    openEditModal(id) {
        const entry = this.data.find(d => String(d.id) === String(id));
        if (!entry) return;

        this.editingId = id;
        this.itemRowCounter = 0;

        document.getElementById('calendarioModalTitle').textContent = 'Editar Provisão';
        document.getElementById('calendarioModalDate').value = entry.date;
        document.getElementById('calendarioModalWithdrawalDate').value = entry.withdrawal_date || '';
        document.getElementById('calendarioModalDescription').value = entry.description || '';
        document.getElementById('calendarioModalNotes').value = entry.notes || '';
        document.getElementById('calendarioModalItems').innerHTML = '';

        const items = Array.isArray(entry.items) ? entry.items : [];
        if (items.length === 0) {
            this.addItemRow();
        } else {
            items.forEach(item => {
                this.addItemRow(item.type, item.qty);
            });
        }

        this.updateModalTotal();
        document.getElementById('calendarioModal').classList.add('active');
    },

    closeModal() {
        document.getElementById('calendarioModal').classList.remove('active');
    },

    addItemRow(type, qty) {
        const container = document.getElementById('calendarioModalItems');
        const rowId = `calItemRow_${this.itemRowCounter++}`;

        const typeOptions = Object.entries(this.TYPE_LABELS).map(([key, label]) => 
            `<option value="${key}" ${key === type ? 'selected' : ''}>${label}</option>`
        ).join('');

        const row = document.createElement('div');
        row.id = rowId;
        row.style.cssText = 'display: flex; gap: 0.5rem; align-items: center; margin-bottom: 0.5rem;';
        row.innerHTML = `
            <select class="form-control cal-item-type" style="flex: 2;" onchange="calendario.updateModalTotal()">
                <option value="">Selecione o tipo</option>
                ${typeOptions}
            </select>
            <input type="number" class="form-control cal-item-qty" placeholder="Qtd" min="1" value="${qty || ''}" style="flex: 1;" oninput="calendario.updateModalTotal()">
            <span class="cal-item-subtotal" style="flex: 1; text-align: right; font-weight: 600; color: var(--text-muted); font-size: 0.85rem;">R$ 0,00</span>
            <button class="btn btn-error" style="padding: 0.2rem 0.4rem;" onclick="document.getElementById('${rowId}').remove(); calendario.updateModalTotal();" title="Remover">✕</button>
        `;

        container.appendChild(row);
        this.updateModalTotal();
    },

    updateModalTotal() {
        const container = document.getElementById('calendarioModalItems');
        let total = 0;

        container.querySelectorAll('div[id^="calItemRow_"]').forEach(row => {
            const typeSelect = row.querySelector('.cal-item-type');
            const qtyInput = row.querySelector('.cal-item-qty');
            const subtotalSpan = row.querySelector('.cal-item-subtotal');

            const type = typeSelect ? typeSelect.value : '';
            const qty = qtyInput ? parseInt(qtyInput.value) || 0 : 0;
            
            const unitValue = this.TYPE_VALUES[type] || 0;
            const subtotal = unitValue * qty;
            total += subtotal;

            if (subtotalSpan) {
                subtotalSpan.textContent = this.formatCurrency(subtotal);
                subtotalSpan.style.color = subtotal > 0 ? 'var(--success-color)' : 'var(--text-muted)';
            }
        });

        document.getElementById('calendarioModalTotal').textContent = this.formatCurrency(total);
        this.generateBankRequestText();
    },

    generateBankRequestText() {
        const withdrawalDateVal = document.getElementById('calendarioModalWithdrawalDate').value;
        let withdrawalDateStr = '(Sem data de saque definida)';
        if (withdrawalDateVal) {
            const [y, m, d] = withdrawalDateVal.split('-');
            withdrawalDateStr = `${d}/${m}/${y}`;
        }

        let itemsText = '';
        let total = 0;
        const container = document.getElementById('calendarioModalItems');

        const rows = container.querySelectorAll('div[id^="calItemRow_"]');
        if (rows.length > 0) {
            rows.forEach(row => {
                const typeSelect = row.querySelector('.cal-item-type');
                const qtyInput = row.querySelector('.cal-item-qty');
                const type = typeSelect ? typeSelect.value : '';
                const qty = qtyInput ? parseInt(qtyInput.value) || 0 : 0;
                
                if (type && qty > 0) {
                    const noteName = this.TEXT_MAPPING[type] || this.TYPE_LABELS[type] || type;
                    const itemTotal = (this.TYPE_VALUES[type] || 0) * qty;
                    total += itemTotal;
                    itemsText += `${noteName} = ${this.formatCurrency(itemTotal)}\n`;
                }
            });
        }
        
        if (!itemsText) {
            itemsText = 'Nenhuma nota especificada.\n';
        }

        const text = `Bom dia pessoal, peço por gentileza que essa solicitação seja encaminhada por vocês para agência 3139-9 (Halfred- JF)\n\n` +
                     `Prezado (a), venho por meio deste solicitar troco a quantia total será de ${this.formatCurrency(total)}. Sendo dividido da seguinte forma:\n\n` +
                     `${itemsText.trim()}\n\n` +
                     `-> A retirada do troco seria para ${withdrawalDateStr}\n\n` +
                     `Dados bancários\n` +
                     `BANCO: 001\n` +
                     `AGÊNCIA: 3139-9\n` +
                     `C/C: 110667-2\n` +
                     `TITULAR: HALFRED`;

        const textarea = document.getElementById('calendarioModalBankRequestText');
        if (textarea) textarea.value = text;
    },

    async save() {
        if (this._saving) return;
        try {
            const date = document.getElementById('calendarioModalDate').value;
        const withdrawal_date = document.getElementById('calendarioModalWithdrawalDate').value;
        const description = document.getElementById('calendarioModalDescription').value;
        const notes = document.getElementById('calendarioModalNotes').value;

        if (!date) {
            utils.showToast('Data de provisionamento é obrigatória', 'error');
            return;
        }

        // Coletar itens
        const container = document.getElementById('calendarioModalItems');
        const rows = container.querySelectorAll('[id^="calItemRow_"]');
        const items = [];

        rows.forEach(row => {
            const type = row.querySelector('.cal-item-type').value;
            const qty = parseInt(row.querySelector('.cal-item-qty').value) || 0;
            if (type && qty > 0) {
                items.push({ type, qty });
            }
        });

        this._saving = true;
        try {
            const url = this.editingId ? `/api/calendario/${this.editingId}` : '/api/calendario';
            const method = this.editingId ? 'PUT' : 'POST';

            const response = await app.apiRequest(url, {
                method,
                body: JSON.stringify({ date, withdrawal_date, description, items, notes })
            });

            if (response.ok) {
                utils.showToast(this.editingId ? 'Provisão atualizada!' : 'Provisão criada!', 'success');
                this.closeModal();
                this.loadData();
            } else {
                const err = await response.json();
                utils.showToast(err.error || 'Erro ao salvar', 'error');
            }
        } catch (error) {
            console.error('Erro ao salvar:', error);
            utils.showToast('Erro de conexão', 'error');
        } finally {
            this._saving = false;
        }
        } catch (fatalError) {
            this._saving = false;
            console.error(fatalError);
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

    focusAmountInput(el) {
        if (!el || !el.value) return;
        if (/,00$/.test(el.value)) {
            el.value = el.value.slice(0, -3);
        }
        el._lastAmtVal = el.value;
    },

    formatAmountInput(el, ev) {
        if (!el) return;
        const prevFormatted = el._lastAmtVal != null ? el._lastAmtVal : '';
        let val = el.value || '';
        const cursor = typeof el.selectionStart === 'number' ? el.selectionStart : val.length;

        const prevDotCount = prevFormatted.split('.').length - 1;
        const curDotCount = val.split('.').length - 1;
        const isPaste = Boolean(ev && (ev.inputType === 'insertFromPaste' || ev.inputType === 'insertFromDrop'));
        const userJustTypedDotOrComma = !isPaste
            && cursor > 0
            && (val[cursor - 1] === ',' || (val[cursor - 1] === '.' && (curDotCount > prevDotCount || val === '.' || (ev && ev.data === '.'))));

        let activeCommaOriginalIdx = -1;
        if (userJustTypedDotOrComma) {
            val = val.slice(0, cursor - 1) + ',' + val.slice(cursor);
            activeCommaOriginalIdx = cursor - 1;
        } else if (!val.includes(',') && /^\s*\d+\.\d{1,2}\s*$/.test(val)) {
            const dotIdx = val.lastIndexOf('.');
            val = val.slice(0, dotIdx) + ',' + val.slice(dotIdx + 1);
            activeCommaOriginalIdx = dotIdx;
        } else if (val.indexOf(',') !== val.lastIndexOf(',')) {
            activeCommaOriginalIdx = (cursor > 0 && val[cursor - 1] === ',')
                ? (cursor - 1)
                : val.indexOf(',');
        } else {
            activeCommaOriginalIdx = val.indexOf(',');
        }

        let cleaned = '';
        let sigBeforeCursor = 0;
        for (let i = 0; i < val.length; i++) {
            const ch = val[i];
            const keep = (ch >= '0' && ch <= '9') || (ch === ',' && i === activeCommaOriginalIdx);
            if (keep) {
                cleaned += ch;
                if (i < cursor) sigBeforeCursor++;
            }
        }

        const commaIdx = cleaned.indexOf(',');
        let intPart = commaIdx >= 0 ? cleaned.slice(0, commaIdx) : cleaned;
        const decPart = commaIdx >= 0 ? cleaned.slice(commaIdx + 1, commaIdx + 3) : null;

        const trimmedInt = intPart.replace(/^0+(?=\d)/, '');
        const strippedZeros = intPart.length - trimmedInt.length;
        if (strippedZeros > 0) {
            intPart = trimmedInt;
            sigBeforeCursor = Math.max(0, sigBeforeCursor - strippedZeros);
        }
        if (intPart === '' && decPart !== null) {
            intPart = '0';
            sigBeforeCursor += 1;
        }

        const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
        const nextVal = decPart !== null ? `${formattedInt},${decPart}` : formattedInt;

        el.value = nextVal;
        el._lastAmtVal = nextVal;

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
            el._lastAmtVal = el.value;
        }
    },

    openSaqueConfirmModal(id) {
        const p = (this.data || []).find(d => String(d.id) === String(id))
            || (this._alertProvisionsMap && this._alertProvisionsMap[id]);
        if (!p) {
            utils.showToast('Provisão não encontrada', 'error');
            return;
        }

        const existing = document.getElementById('calendarioSaqueConfirmModal');
        if (existing) existing.remove();

        const provVal = Math.round((parseFloat(p.total_value) || 0) * 100) / 100;
        this._saqueConfirmTarget = p;
        this._saqueDoneChoice = null;
        this._saqueMatchChoice = provVal > 0 ? null : 'no';

        const todayStr = this._localDateStr(new Date());
        const defaultDate = (p.withdrawal_date && /^\d{4}-\d{2}-\d{2}$/.test(p.withdrawal_date))
            ? p.withdrawal_date
            : todayStr;
        const dateProvStr = p.date ? this.formatDate(p.date) : '-';
        const dateSaqueStr = p.withdrawal_date ? this.formatDate(p.withdrawal_date) : 'Não definida';
        const inputStyle = 'width: 100%; padding: 0.72rem; border-radius: 8px; border: 1px solid var(--border-color); background: var(--bg-input); color: var(--text-primary);';

        const step2MatchQuestionHtml = provVal > 0
            ? `
                <div style="margin-bottom: 1rem;">
                    <label style="display: block; font-weight: 700; color: var(--text-primary); margin-bottom: 0.5rem;">
                        2. O valor sacado condiz com o provisionado (${this.formatCurrency(provVal)})?
                    </label>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.6rem;">
                        <button type="button" id="calSaqueBtnMatchYes" onclick="calendario.selectSaqueMatch('yes')" style="padding: 0.7rem 0.75rem; border-radius: 8px; border: 2px solid var(--border-color); background: var(--bg-secondary); color: var(--text-primary); cursor: pointer; font-weight: 600; font-size: 0.88rem; transition: all 0.15s;">
                            ✅ Sim, condiz<br><small style="font-weight: 500; opacity: 0.85;">${this.formatCurrency(provVal)}</small>
                        </button>
                        <button type="button" id="calSaqueBtnMatchNo" onclick="calendario.selectSaqueMatch('no')" style="padding: 0.7rem 0.75rem; border-radius: 8px; border: 2px solid var(--border-color); background: var(--bg-secondary); color: var(--text-primary); cursor: pointer; font-weight: 600; font-size: 0.88rem; transition: all 0.15s;">
                            ✏️ Não, valor diferente<br><small style="font-weight: 500; opacity: 0.85;">Informar valor sacado</small>
                        </button>
                    </div>
                </div>
            `
            : `
                <div style="margin-bottom: 0.9rem; padding: 0.7rem 0.85rem; border-radius: 8px; background: rgba(245, 158, 11, 0.12); border: 1px solid var(--warning-color); color: var(--warning-color); font-size: 0.84rem; line-height: 1.4;">
                    ⚠️ Esta provisão está com valor provisionado de <strong>R$ 0,00</strong> (sem itens detalhados). Informe abaixo o valor efetivamente sacado para lançar o <strong>Saque Troco</strong>:
                </div>
            `;

        const modalHtml = `
            <div id="calendarioSaqueConfirmModal" class="modal active" style="display: flex; position: fixed; z-index: 1050; left: 0; top: 0; width: 100%; height: 100%; overflow: auto; background-color: rgba(0,0,0,0.68); justify-content: center; align-items: center;">
                <div class="modal-content card" style="width: 500px; max-width: 94%; background: var(--bg-card); padding: 1.75rem; border-radius: 12px; border: 1px solid var(--border-color); position: relative;">
                    <span class="close" onclick="calendario.closeSaqueConfirmModal()" style="position: absolute; right: 16px; top: 10px; font-size: 24px; cursor: pointer; color: var(--text-muted);">&times;</span>
                    <h3 style="margin-top: 0; margin-bottom: 1rem; color: var(--text-primary); display: flex; align-items: center; gap: 0.5rem;">
                        🏦 Confirmar Saque do Provisionamento
                    </h3>

                    <div style="background: var(--bg-secondary); border: 1px solid var(--border-color); border-left: 4px solid #9b59b6; border-radius: 8px; padding: 0.85rem 1rem; margin-bottom: 1.15rem; font-size: 0.88rem;">
                        <div style="display: flex; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap;">
                            <span>📋 Provisionamento: <strong>${app.escapeHtml(dateProvStr)}</strong></span>
                            <span>🏦 Saque Previsto: <strong>${app.escapeHtml(dateSaqueStr)}</strong></span>
                        </div>
                        ${p.description ? `<div style="margin-top: 0.35rem; color: var(--text-secondary);">Descrição: <strong>${app.escapeHtml(p.description)}</strong></div>` : ''}
                        <div style="margin-top: 0.45rem; font-size: 0.96rem;">
                            Valor Provisionado: <strong style="color: var(--primary); font-size: 1.05rem;">${this.formatCurrency(provVal)}</strong>
                        </div>
                    </div>

                    <div style="margin-bottom: 1rem;">
                        <label style="display: block; font-weight: 700; color: var(--text-primary); margin-bottom: 0.5rem;">
                            1. O saque foi realizado?
                        </label>
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.6rem;">
                            <button type="button" id="calSaqueBtnDoneYes" onclick="calendario.selectSaqueDone('yes')" style="padding: 0.7rem 0.75rem; border-radius: 8px; border: 2px solid var(--border-color); background: var(--bg-secondary); color: var(--text-primary); cursor: pointer; font-weight: 600; font-size: 0.88rem; transition: all 0.15s;">
                                ✅ Sim, foi realizado
                            </button>
                            <button type="button" id="calSaqueBtnDoneNo" onclick="calendario.selectSaqueDone('no')" style="padding: 0.7rem 0.75rem; border-radius: 8px; border: 2px solid var(--border-color); background: var(--bg-secondary); color: var(--text-primary); cursor: pointer; font-weight: 600; font-size: 0.88rem; transition: all 0.15s;">
                                ❌ Não foi realizado
                            </button>
                        </div>
                    </div>

                    <div id="calSaqueDeniedNote" style="display: none; margin-bottom: 1rem; padding: 0.75rem 0.9rem; border-radius: 8px; background: rgba(239, 68, 68, 0.12); border: 1px solid var(--error-color); color: var(--text-primary); font-size: 0.85rem;">
                        Esta solicitação receberá <strong>baixa definitiva como Saque Não Realizado</strong> e <strong>nenhuma entrada</strong> será lançada no Extrato Financeiro.
                    </div>

                    <div id="calSaqueStep2Container" style="display: none;">
                        ${step2MatchQuestionHtml}

                        <div id="calSaqueCustomValueGroup" style="display: ${provVal > 0 ? 'none' : 'block'}; margin-bottom: 1rem;">
                            <label style="display: block; margin-bottom: 0.4rem; color: var(--text-secondary); font-weight: 600;">Valor Efetivamente Sacado (R$)</label>
                            <input type="text" inputmode="decimal" id="calSaqueCustomAmount" placeholder="0,00" autocomplete="off" onfocus="calendario.focusAmountInput(this)" oninput="event.stopPropagation(); calendario.formatAmountInput(this, event); calendario.updateSaquePreview()" onblur="calendario.finalizeAmountInput(this); calendario.updateSaquePreview()" style="${inputStyle}">
                        </div>

                        <div style="margin-bottom: 1rem;">
                            <label style="display: block; margin-bottom: 0.4rem; color: var(--text-secondary); font-weight: 600;">Responsável pelo Saque <span style="color: var(--error-color);">*</span></label>
                            <input type="text" id="calSaqueResponsible" placeholder="Informe o responsável pelo saque..." autocomplete="off" oninput="calendario.updateSaquePreview()" style="${inputStyle}">
                        </div>

                        <div style="margin-bottom: 1rem;">
                            <label style="display: block; margin-bottom: 0.4rem; color: var(--text-secondary); font-weight: 600;">Data do Saque (Entrada no Extrato)</label>
                            <input type="date" id="calSaqueActualDate" value="${app.escapeHtml(defaultDate)}" onchange="calendario.updateSaquePreview()" style="${inputStyle}">
                        </div>

                        <div id="calSaquePreviewBanner" style="display: none; margin-bottom: 1.15rem; padding: 0.75rem 0.9rem; border-radius: 8px; background: rgba(16, 185, 129, 0.12); border: 1px solid var(--success-color); font-size: 0.85rem; line-height: 1.45; color: var(--text-primary);"></div>
                    </div>

                    <div style="display: flex; gap: 0.65rem; justify-content: flex-end; margin-top: 1.2rem;">
                        <button type="button" class="btn btn-secondary" onclick="calendario.closeSaqueConfirmModal()">Cancelar</button>
                        <button type="button" id="calSaqueSubmitBtn" class="btn btn-primary" disabled onclick="calendario.submitSaqueConfirm()">Confirmar</button>
                    </div>
                </div>
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', modalHtml);
    },

    closeSaqueConfirmModal() {
        const modal = document.getElementById('calendarioSaqueConfirmModal');
        if (modal) modal.remove();
        this._saqueConfirmTarget = null;
        this._saqueDoneChoice = null;
        this._saqueMatchChoice = null;
    },

    selectSaqueDone(choice) {
        this._saqueDoneChoice = choice;
        const btnYes = document.getElementById('calSaqueBtnDoneYes');
        const btnNo = document.getElementById('calSaqueBtnDoneNo');
        const step2 = document.getElementById('calSaqueStep2Container');
        const deniedNote = document.getElementById('calSaqueDeniedNote');

        if (btnYes) {
            btnYes.style.borderColor = choice === 'yes' ? 'var(--success-color)' : 'var(--border-color)';
            btnYes.style.background = choice === 'yes' ? 'rgba(16, 185, 129, 0.16)' : 'var(--bg-secondary)';
        }
        if (btnNo) {
            btnNo.style.borderColor = choice === 'no' ? 'var(--error-color)' : 'var(--border-color)';
            btnNo.style.background = choice === 'no' ? 'rgba(239, 68, 68, 0.16)' : 'var(--bg-secondary)';
        }

        if (choice === 'yes') {
            if (deniedNote) deniedNote.style.display = 'none';
            if (step2) step2.style.display = 'block';
            const p = this._saqueConfirmTarget;
            const provVal = p ? (parseFloat(p.total_value) || 0) : 0;
            if (provVal <= 0) {
                const inp = document.getElementById('calSaqueCustomAmount');
                if (inp) setTimeout(() => inp.focus(), 40);
            }
        } else {
            if (step2) step2.style.display = 'none';
            if (deniedNote) deniedNote.style.display = 'block';
        }

        this.updateSaquePreview();
    },

    selectSaqueMatch(choice) {
        this._saqueMatchChoice = choice;
        const btnYes = document.getElementById('calSaqueBtnMatchYes');
        const btnNo = document.getElementById('calSaqueBtnMatchNo');
        const customGroup = document.getElementById('calSaqueCustomValueGroup');
        const customInput = document.getElementById('calSaqueCustomAmount');

        if (btnYes) {
            btnYes.style.borderColor = choice === 'yes' ? 'var(--success-color)' : 'var(--border-color)';
            btnYes.style.background = choice === 'yes' ? 'rgba(16, 185, 129, 0.16)' : 'var(--bg-secondary)';
        }
        if (btnNo) {
            btnNo.style.borderColor = choice === 'no' ? 'var(--warning-color)' : 'var(--border-color)';
            btnNo.style.background = choice === 'no' ? 'rgba(245, 158, 11, 0.16)' : 'var(--bg-secondary)';
        }

        if (customGroup) {
            customGroup.style.display = choice === 'no' ? 'block' : 'none';
        }
        if (choice === 'no' && customInput) {
            if (!customInput.value && this._saqueConfirmTarget && (parseFloat(this._saqueConfirmTarget.total_value) || 0) > 0) {
                customInput.value = this.formatNumberBr(parseFloat(this._saqueConfirmTarget.total_value));
            }
            setTimeout(() => {
                customInput.focus();
                if (typeof customInput.select === 'function') customInput.select();
            }, 40);
        }

        this.updateSaquePreview();
    },

    updateSaquePreview() {
        const submitBtn = document.getElementById('calSaqueSubmitBtn');
        const preview = document.getElementById('calSaquePreviewBanner');
        const p = this._saqueConfirmTarget;
        if (!submitBtn || !p) return;

        if (this._saqueDoneChoice === 'no') {
            submitBtn.disabled = false;
            submitBtn.textContent = '🚫 Dar Baixa (Saque Não Realizado)';
            submitBtn.style.background = 'var(--error-color, #ef4444)';
            submitBtn.style.color = '#fff';
            if (preview) preview.style.display = 'none';
            return;
        }

        submitBtn.style.background = '';
        submitBtn.style.color = '';

        if (this._saqueDoneChoice !== 'yes') {
            submitBtn.disabled = true;
            submitBtn.textContent = 'Confirmar';
            if (preview) preview.style.display = 'none';
            return;
        }

        const provVal = Math.round((parseFloat(p.total_value) || 0) * 100) / 100;
        const dateVal = document.getElementById('calSaqueActualDate') ? document.getElementById('calSaqueActualDate').value : '';
        const respVal = document.getElementById('calSaqueResponsible') ? document.getElementById('calSaqueResponsible').value.trim() : '';
        let finalAmount = NaN;

        if (this._saqueMatchChoice === 'yes' && provVal > 0) {
            finalAmount = provVal;
        } else if (this._saqueMatchChoice === 'no') {
            const customVal = document.getElementById('calSaqueCustomAmount') ? document.getElementById('calSaqueCustomAmount').value : '';
            finalAmount = this.parseAmountValue(customVal);
        }

        const isValid = Boolean(dateVal && respVal && Number.isFinite(finalAmount) && finalAmount > 0);
        submitBtn.disabled = !isValid;
        submitBtn.textContent = '✅ Confirmar Saque e Lançar Entrada';

        if (preview) {
            if (!isValid) {
                preview.style.display = 'none';
            } else {
                const descLabel = p.description ? `Saque Troco - ${p.description}` : 'Saque Troco';
                const diff = Math.round((finalAmount - provVal) * 100) / 100;
                const diffHtml = (provVal > 0 && Math.abs(diff) >= 0.01)
                    ? `<div style="margin-top: 0.25rem; color: var(--warning-color); font-weight: 600;">⚠️ Diferença vs. provisionado: ${diff > 0 ? '+' : ''}${this.formatCurrency(diff)}</div>`
                    : '';
                preview.style.display = 'block';
                preview.innerHTML = `
                    📈 Será lançada automaticamente uma <strong>Entrada</strong> no Extrato Financeiro como <strong>"${app.escapeHtml(descLabel)}"</strong> (Resp.: <strong>${app.escapeHtml(respVal)}</strong>) em <strong>${app.escapeHtml(this.formatDate(dateVal))}</strong> no valor de <strong style="color: var(--success-color);">${this.formatCurrency(finalAmount)}</strong>.
                    ${diffHtml}
                `;
            }
        }
    },

    async submitSaqueConfirm() {
        if (this._submittingSaque) return;
        const p = this._saqueConfirmTarget;
        if (!p) return;

        if (this._saqueDoneChoice === 'no') {
            await this._applySaqueNaoRealizado(p.id, true);
            return;
        }

        const provVal = Math.round((parseFloat(p.total_value) || 0) * 100) / 100;
        const dateVal = document.getElementById('calSaqueActualDate') ? document.getElementById('calSaqueActualDate').value : '';
        const respVal = document.getElementById('calSaqueResponsible') ? document.getElementById('calSaqueResponsible').value.trim() : '';
        const matchesProvisioned = this._saqueMatchChoice === 'yes' && provVal > 0;
        const amountVal = matchesProvisioned
            ? provVal
            : this.parseAmountValue(document.getElementById('calSaqueCustomAmount') ? document.getElementById('calSaqueCustomAmount').value : '');

        if (!dateVal || !respVal || !Number.isFinite(amountVal) || amountVal <= 0) {
            utils.showToast('Preencha o responsável, uma data válida e um valor sacado maior que zero.', 'error');
            return;
        }

        const submitBtn = document.getElementById('calSaqueSubmitBtn');
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = 'Lançando Saque Troco...';
        }

        this._submittingSaque = true;
        try {
            const response = await app.apiRequest(`/api/calendario/${p.id}/status`, {
                method: 'PUT',
                body: JSON.stringify({
                    status: 'sacado',
                    withdrawal_confirmed: true,
                    matches_provisioned: matchesProvisioned,
                    withdrawn_amount: amountVal,
                    withdrawal_date: dateVal,
                    responsible: respVal
                })
            });

            if (response.ok) {
                this.closeSaqueConfirmModal();
                const alertModal = document.getElementById('calendarioAlertModal');
                if (alertModal) alertModal.classList.remove('active');

                if (typeof app.clearApiCache === 'function') app.clearApiCache();
                utils.showToast(`Saque confirmado! Entrada "Saque Troco" (${this.formatCurrency(amountVal)}) lançada no Extrato Financeiro.`, 'success');

                await this.loadData();
                if (typeof extrato !== 'undefined' && extrato.initialized) {
                    const extView = document.getElementById('extratoFinanceiroView');
                    if (extView && !extView.classList.contains('hidden')) {
                        extrato.load({ promptDue: false });
                    }
                }
            } else {
                const err = await response.json();
                utils.showToast(err.error || 'Erro ao confirmar saque', 'error');
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.textContent = '✅ Confirmar Saque e Lançar Entrada';
                }
            }
        } catch (error) {
            console.error('Erro ao confirmar saque:', error);
            utils.showToast('Erro de conexão ao confirmar saque', 'error');
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = '✅ Confirmar Saque e Lançar Entrada';
            }
        } finally {
            this._submittingSaque = false;
        }
    },

    async markSaqueNaoRealizado(id) {
        if (!confirm('Confirmar baixa desta solicitação como Saque Não Realizado?')) return;
        await this._applySaqueNaoRealizado(id, false);
    },

    async _applySaqueNaoRealizado(id, fromConfirmModal = false) {
        if (this._submittingSaque) return;
        const submitBtn = document.getElementById('calSaqueSubmitBtn');
        if (fromConfirmModal && submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = 'Dando baixa...';
        }

        this._submittingSaque = true;
        try {
            const response = await app.apiRequest(`/api/calendario/${id}/status`, {
                method: 'PUT',
                body: JSON.stringify({ status: 'nao_realizado' })
            });

            if (response.ok) {
                if (fromConfirmModal) {
                    this.closeSaqueConfirmModal();
                }

                // Remover item do modal de alertas (e fechar o modal caso não restem outros alertas)
                const alertCard = document.getElementById(`calAlertItem_${id}_saque`);
                if (alertCard) alertCard.remove();
                const alertProvCard = document.getElementById(`calAlertItem_${id}_prov`);
                if (alertProvCard) alertProvCard.remove();

                const alertBody = document.getElementById('calendarioAlertBody');
                const remainingCards = alertBody ? alertBody.querySelectorAll('[data-cal-alert-item="1"]') : [];
                const alertModal = document.getElementById('calendarioAlertModal');
                if (alertModal && (!remainingCards || remainingCards.length === 0)) {
                    alertModal.classList.remove('active');
                }

                if (typeof app.clearApiCache === 'function') app.clearApiCache();
                utils.showToast('Baixa realizada: solicitação encerrada como Saque Não Realizado.', 'success');

                if (this.initialized) {
                    await this.loadData();
                }
                if (typeof mainDashboard !== 'undefined' && typeof mainDashboard.loadCalendarSummary === 'function') {
                    const dashView = document.getElementById('dashboardView');
                    if (dashView && !dashView.classList.contains('hidden')) {
                        mainDashboard.loadCalendarSummary();
                    }
                }
            } else {
                const err = await response.json();
                utils.showToast(err.error || 'Erro ao dar baixa na solicitação', 'error');
                if (fromConfirmModal && submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.textContent = '🚫 Dar Baixa (Saque Não Realizado)';
                }
            }
        } catch (error) {
            console.error('Erro ao registrar saque não realizado:', error);
            utils.showToast('Erro de conexão ao dar baixa no saque', 'error');
            if (fromConfirmModal && submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = '🚫 Dar Baixa (Saque Não Realizado)';
            }
        } finally {
            this._submittingSaque = false;
        }
    },

    async updateStatus(id, newStatus) {
        if (newStatus === 'sacado') {
            this.openSaqueConfirmModal(id);
            return;
        }

        const entry = (this.data || []).find(d => String(d.id) === String(id));
        if (entry && entry.status === 'sacado' && newStatus !== 'sacado') {
            const ok = confirm('Deseja voltar o status de Sacado? A entrada "Saque Troco" vinculada no Extrato Financeiro também será estornada/removida.');
            if (!ok) return;
        }

        try {
            const response = await app.apiRequest(`/api/calendario/${id}/status`, {
                method: 'PUT',
                body: JSON.stringify({ status: newStatus })
            });

            if (response.ok) {
                if (typeof app.clearApiCache === 'function') app.clearApiCache();
                const statusLabels = { pendente: 'Pendente', provisionado: 'Provisionado', sacado: 'Sacado', nao_realizado: 'Saque Não Realizado' };
                utils.showToast(`Status atualizado para ${statusLabels[newStatus]}`, 'success');
                this.loadData();
                if (typeof extrato !== 'undefined' && extrato.initialized) {
                    const extView = document.getElementById('extratoFinanceiroView');
                    if (extView && !extView.classList.contains('hidden')) {
                        extrato.load({ promptDue: false });
                    }
                }
            } else {
                const err = await response.json();
                utils.showToast(err.error || 'Erro ao atualizar status', 'error');
            }
        } catch (error) {
            console.error('Erro ao atualizar status:', error);
            utils.showToast('Erro de conexão', 'error');
        }
    },

    async deleteEntry(id) {
        if (!confirm('Tem certeza que deseja excluir esta provisão?')) return;

        try {
            const response = await app.apiRequest(`/api/calendario/${id}`, { method: 'DELETE' });
            if (response.ok) {
                utils.showToast('Provisão excluída', 'success');
                this.loadData();
            } else {
                const err = await response.json();
                utils.showToast(err.error || 'Erro ao excluir', 'error');
            }
        } catch (error) {
            console.error('Erro ao excluir provisão:', error);
            utils.showToast('Erro de conexão', 'error');
        }
    },

    // === Geração de Texto de Solicitação ===
    copySolicitation(id) {
        const p = this.data.find(d => String(d.id) === String(id));
        if (!p) return;

        let itemsText = '';
        if (p.items && p.items.length > 0) {
            p.items.forEach(item => {
                const noteName = this.TEXT_MAPPING[item.type] || this.TYPE_LABELS[item.type] || item.type;
                const itemTotal = (this.TYPE_VALUES[item.type] || 0) * (item.qty || 0);
                itemsText += `${noteName} = ${this.formatCurrency(itemTotal)}\n`;
            });
        } else {
            itemsText = 'Nenhuma nota especificada.\n';
        }

        const withdrawalDateStr = p.withdrawal_date ? this.formatDate(p.withdrawal_date) : '(Sem data de saque definida)';

        const text = `Bom dia pessoal, peço por gentileza que essa solicitação seja encaminhada por vocês para agência 3139-9 (Halfred- JF)\n\n` +
                     `Prezado (a), venho por meio deste solicitar troco a quantia total será de ${this.formatCurrency(p.total_value || 0)}. Sendo dividido da seguinte forma:\n\n` +
                     `${itemsText.trim()}\n\n` +
                     `-> A retirada do troco seria para ${withdrawalDateStr}\n\n` +
                     `Dados bancários\n` +
                     `BANCO: 001\n` +
                     `AGÊNCIA: 3139-9\n` +
                     `C/C: 110667-2\n` +
                     `TITULAR: HALFRED`;

        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(() => {
                utils.showToast('Texto da solicitação copiado!', 'success');
            }).catch(err => {
                console.error('Erro ao copiar:', err);
                this._fallbackCopyText(text);
            });
        } else {
            this._fallbackCopyText(text);
        }
    },

    _fallbackCopyText(text) {
        const textArea = document.createElement("textarea");
        textArea.value = text;
        textArea.style.top = "0";
        textArea.style.left = "0";
        textArea.style.position = "fixed";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        try {
            document.execCommand('copy');
            utils.showToast('Texto da solicitação copiado!', 'success');
        } catch (err) {
            console.error('Fallback: Erro ao copiar', err);
            utils.showToast('Erro ao copiar solicitação.', 'error');
        }
        document.body.removeChild(textArea);
    },

    // === Importação Excel ===
    openImportModal() {
        document.getElementById('calendarioImportModal').classList.add('active');
        document.getElementById('calendarioImportFile').value = '';
        document.getElementById('calendarioImportPreview').innerHTML = '<p class="text-muted text-center" style="padding: 2rem;">Selecione um arquivo Excel para visualizar os dados</p>';
        document.getElementById('calendarioImportBtn').disabled = true;
        this._importData = null;
    },

    closeImportModal() {
        document.getElementById('calendarioImportModal').classList.remove('active');
        this._importData = null;
    },

    async processExcelFile(input) {
        const file = input.files[0];
        if (!file) return;

        try { await loadXLSX(); } catch(e) { utils.showToast('Erro ao carregar biblioteca Excel', 'error'); return; }

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const sheetName = workbook.SheetNames[0];
                const sheet = workbook.Sheets[sheetName];
                // Usando raw: true para que o Excel retorne os números seriais das datas (ex: 45123)
                // Isso evita problemas de formatação de data MM/DD/YYYY vs DD/MM/YYYY
                const jsonData = XLSX.utils.sheet_to_json(sheet, { raw: true });

                console.log('[Calendario Import] Colunas detectadas:', Object.keys(jsonData[0] || {}));
                console.log('[Calendario Import] Primeira linha:', jsonData[0]);
                console.log('[Calendario Import] Total de linhas:', jsonData.length);

                if (jsonData.length === 0) {
                    utils.showToast('Planilha vazia', 'error');
                    return;
                }

                const entries = this._parseExcelData(jsonData);
                this._importData = entries;

                if (entries.length === 0) {
                    const cols = Object.keys(jsonData[0] || {}).join(', ');
                    utils.showToast(`Nenhuma data válida encontrada. Colunas: ${cols}`, 'error');
                    document.getElementById('calendarioImportPreview').innerHTML = `
                        <div style="padding: 1rem; color: var(--error-color);">
                            <p><strong>Nenhuma entrada válida encontrada.</strong></p>
                            <p style="font-size: 0.85rem;">Colunas detectadas: <code>${cols}</code></p>
                            <p style="font-size: 0.85rem;">Primeira linha: <code>${JSON.stringify(jsonData[0])}</code></p>
                            <p style="font-size: 0.85rem; margin-top: 0.5rem;">Certifique-se de que as colunas se chamam <strong>"Data Provisionamento"</strong> e <strong>"Data Saque"</strong>, e as datas estejam no formato DD/MM/AAAA.</p>
                        </div>`;
                }

                this._renderImportPreview(entries);
                document.getElementById('calendarioImportBtn').disabled = entries.length === 0;
            } catch (error) {
                console.error('Erro ao processar Excel:', error);
                utils.showToast('Erro ao ler o arquivo: ' + error.message, 'error');
            }
        };
        reader.readAsArrayBuffer(file);
    },

    _parseExcelData(jsonData) {
        const entries = [];
        const columns = Object.keys(jsonData[0] || {});

        console.log('[Calendario Import] Todas as colunas:', columns);

        // Detectar coluna de Data Provisionamento
        let provDateCol = columns.find(c => /provis/i.test(c));
        if (!provDateCol) provDateCol = columns.find(c => /prov/i.test(c));
        
        // Detectar coluna de Data Saque
        let saqueCol = columns.find(c => /saque/i.test(c));
        if (!saqueCol) saqueCol = columns.find(c => /retirada|withdraw/i.test(c));

        // Fallback para qualquer coluna com "data" no nome
        if (!provDateCol && !saqueCol) {
            const dataCols = columns.filter(c => /data|date/i.test(c));
            if (dataCols.length >= 2) {
                provDateCol = dataCols[0];
                saqueCol = dataCols[1];
            } else if (dataCols.length === 1) {
                provDateCol = dataCols[0];
            } else {
                // Usar primeira e segunda coluna como fallback
                provDateCol = columns[0];
                saqueCol = columns.length > 1 ? columns[1] : null;
            }
        }

        const descCol = columns.find(c => /descri|desc|obs/i.test(c));

        console.log('[Calendario Import] Coluna provisionamento:', provDateCol);
        console.log('[Calendario Import] Coluna saque:', saqueCol);
        console.log('[Calendario Import] Coluna descrição:', descCol);

        jsonData.forEach((row, idx) => {
            const rawDate = row[provDateCol];
            const dateVal = this._parseExcelDate(rawDate);
            
            if (!dateVal) {
                console.warn(`[Calendario Import] Linha ${idx + 1}: data inválida:`, rawDate);
                return;
            }

            const rawWithdrawal = saqueCol ? row[saqueCol] : null;
            const withdrawalDate = rawWithdrawal ? this._parseExcelDate(rawWithdrawal) : null;

            entries.push({
                date: dateVal,
                withdrawal_date: withdrawalDate || '',
                description: descCol ? (row[descCol] || '').toString().trim() : '',
                items: [],
                notes: ''
            });
        });

        console.log('[Calendario Import] Entradas válidas:', entries.length);
        return entries.sort((a, b) => a.date.localeCompare(b.date));
    },

    _parseExcelDate(val) {
        if (!val) return null;
        
        const str = String(val).trim();
        if (!str) return null;

        // Formato YYYY-MM-DD
        if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
            return str.substring(0, 10);
        }

        // Date object
        if (val instanceof Date && !isNaN(val.getTime())) {
            const y = val.getFullYear();
            const m = String(val.getMonth() + 1).padStart(2, '0');
            const d = String(val.getDate()).padStart(2, '0');
            return `${y}-${m}-${d}`;
        }

        // DD/MM/YYYY ou DD-MM-YYYY
        const matchDMY = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
        if (matchDMY) {
            const [, d, m, y] = matchDMY;
            return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
        }

        // DD/MM/YY
        const matchDMY2 = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2})$/);
        if (matchDMY2) {
            const [, d, m, y] = matchDMY2;
            const fullYear = parseInt(y) > 50 ? `19${y}` : `20${y}`;
            return `${fullYear}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
        }

        // Número serial do Excel (ex: 46204)
        const num = Number(str);
        if (!isNaN(num) && num > 1000 && num < 100000) {
            const excelEpoch = new Date(1899, 11, 30);
            const date = new Date(excelEpoch.getTime() + num * 86400000);
            const y = date.getFullYear();
            const m = String(date.getMonth() + 1).padStart(2, '0');
            const d = String(date.getDate()).padStart(2, '0');
            return `${y}-${m}-${d}`;
        }

        // ISO string completa (2026-07-01T00:00:00.000Z)
        if (/^\d{4}-\d{2}-\d{2}T/.test(str)) {
            return str.substring(0, 10);
        }

        // Tentar Date.parse como último recurso
        const parsed = new Date(str);
        if (!isNaN(parsed.getTime()) && parsed.getFullYear() > 2000) {
            const y = parsed.getFullYear();
            const m = String(parsed.getMonth() + 1).padStart(2, '0');
            const d = String(parsed.getDate()).padStart(2, '0');
            return `${y}-${m}-${d}`;
        }

        console.warn('[Calendario Import] Data não reconhecida:', val, typeof val);
        return null;
    },

    _renderImportPreview(entries) {
        const preview = document.getElementById('calendarioImportPreview');

        if (entries.length === 0) {
            preview.innerHTML = '<p class="text-muted text-center" style="padding: 2rem;">Nenhuma entrada válida encontrada no arquivo</p>';
            return;
        }

        let html = `<p style="margin-bottom: 0.5rem; font-weight: 600;">${entries.length} provisões encontradas:</p>`;
        html += `<div style="max-height: 300px; overflow-y: auto;">`;
        html += `<table style="width: 100%; font-size: 0.85rem;">
            <thead><tr>
                <th style="text-align: center;">Data Provisionamento</th>
                <th style="text-align: center;">Data Saque</th>
                <th>Descrição</th>
            </tr></thead><tbody>`;

        entries.forEach(e => {
            const [y, m, d] = e.date.split('-');
            let dateSaqueStr = '-';
            if (e.withdrawal_date) {
                const [yw, mw, dw] = e.withdrawal_date.split('-');
                dateSaqueStr = `${dw}/${mw}/${yw}`;
            }

            html += `<tr>
                <td style="text-align: center; white-space: nowrap;">${d}/${m}/${y}</td>
                <td style="text-align: center; white-space: nowrap;">${dateSaqueStr}</td>
                <td>${app.escapeHtml(e.description || '-')}</td>
            </tr>`;
        });

        html += '</tbody></table></div>';
        preview.innerHTML = html;
    },

    async importConfirm() {
        if (!this._importData || this._importData.length === 0) {
            if (typeof utils !== 'undefined' && utils.showToast) utils.showToast('Nenhum dado para importar', 'error');
            return;
        }

        const btn = document.getElementById('calendarioImportBtn');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = 'Importando...';
        }

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 15000); // 15 seconds timeout

        try {
            console.log('[Import] Fazendo request para /api/calendario/import', this._importData);
            const response = await app.apiRequest('/api/calendario/import', {
                method: 'POST',
                body: JSON.stringify({ entries: this._importData }),
                signal: controller.signal
            });
            clearTimeout(timeoutId);

            if (response.ok) {
                const result = await response.json();
                if (typeof utils !== 'undefined' && utils.showToast) utils.showToast(result.message || 'Importação concluída!', 'success');
                alert(result.message || 'Importação concluída!');
                this.closeImportModal();
                this.loadData();
            } else {
                const err = await response.json();
                if (typeof utils !== 'undefined' && utils.showToast) utils.showToast(err.error || 'Erro na importação', 'error');
                alert('Erro: ' + (err.error || 'Desconhecido'));
            }
        } catch (error) {
            clearTimeout(timeoutId);
            console.error('Erro na importação:', error);
            if (error.name === 'AbortError') {
                alert('Erro: O servidor demorou muito para responder (Timeout de 15s).');
            } else {
                alert('Erro de conexão ao importar. Veja o console.');
            }
            if (typeof utils !== 'undefined' && utils.showToast) utils.showToast('Erro de conexão', 'error');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = 'Importar';
            }
        }
    },

    // === Utilitários ===
    formatDate(dateStr) {
        if (!dateStr) return '';
        const [y, m, d] = dateStr.split('-');
        return `${d}/${m}/${y}`;
    },

    formatCurrency(value) {
        return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value || 0);
    },

    // === Download Modelo Excel ===
    async downloadTemplate() {
        await loadXLSX();
        const headerRow = ['Data Provisionamento', 'Data Saque'];
        
        // Dados de exemplo
        const exampleRows = [
            ['01/07/2026', '03/07/2026'],
            ['08/07/2026', '10/07/2026'],
            ['15/07/2026', '17/07/2026'],
            ['22/07/2026', '24/07/2026']
        ];

        const wsData = [headerRow, ...exampleRows];
        const ws = XLSX.utils.aoa_to_sheet(wsData);

        ws['!cols'] = [
            { wch: 22 },  // Data Provisionamento
            { wch: 22 }   // Data Saque
        ];

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Calendário');

        // Aba de instruções
        const instrData = [
            ['INSTRUÇÕES DE PREENCHIMENTO'],
            [''],
            ['1. Preencha as datas no formato DD/MM/AAAA'],
            ['2. "Data Provisionamento" = data para solicitar ao banco'],
            ['3. "Data Saque" = data para retirar o dinheiro no banco'],
            ['4. Cada linha representa um ciclo de provisionamento/saque']
        ];
        const wsInstr = XLSX.utils.aoa_to_sheet(instrData);
        wsInstr['!cols'] = [{ wch: 55 }];
        XLSX.utils.book_append_sheet(wb, wsInstr, 'Instruções');

        XLSX.writeFile(wb, 'modelo_calendario.xlsx');
        utils.showToast('Modelo baixado com sucesso!', 'success');
    },

    // === Exportar dados atuais ===
    async exportData() {
        await loadXLSX();
        if (this.data.length === 0) {
            utils.showToast('Nenhum dado para exportar', 'error');
            return;
        }

        const headerRow = ['Data Provisionamento', 'Data Saque', 'Status', 'Descrição'];
        const rows = this.data.map(p => {
            const [y, m, d] = p.date.split('-');
            const dateProv = `${d}/${m}/${y}`;
            let dateSaque = '';
            if (p.withdrawal_date) {
                const [yw, mw, dw] = p.withdrawal_date.split('-');
                dateSaque = `${dw}/${mw}/${yw}`;
            }
            return [dateProv, dateSaque, p.status || '', p.description || ''];
        });

        const wsData = [headerRow, ...rows];
        const ws = XLSX.utils.aoa_to_sheet(wsData);
        ws['!cols'] = [{ wch: 22 }, { wch: 22 }, { wch: 14 }, { wch: 30 }];

        const wb = XLSX.utils.book_new();
        const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
        XLSX.utils.book_append_sheet(wb, ws, 'Calendário');
        XLSX.writeFile(wb, `calendario_${monthNames[this.currentMonth]}_${this.currentYear}.xlsx`);
        utils.showToast('Dados exportados com sucesso!', 'success');
    },

    // === Sistema de Alertas ===
    async checkAlerts() {
        try {
            const today = new Date();
            const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
            const in7days = new Date(todayMidnight);
            in7days.setDate(in7days.getDate() + 7);

            const todayStr = this._localDateStr(todayMidnight);
            const in7daysStr = this._localDateStr(in7days);

            // Buscar provisões dos próximos 2 meses para cobrir o range de 7 dias
            const month1 = today.getMonth() + 1;
            const year1 = today.getFullYear();
            const month2 = in7days.getMonth() + 1;
            const year2 = in7days.getFullYear();

            const params1 = `month=${month1}&year=${year1}`;
            let allData = [];

            const res1 = await app.apiRequest(`/api/calendario?${params1}`);
            if (res1.ok) {
                allData = await res1.json();
            }

            // Se o range cruza meses, buscar o segundo mês também
            if (month1 !== month2 || year1 !== year2) {
                const params2 = `month=${month2}&year=${year2}`;
                const res2 = await app.apiRequest(`/api/calendario?${params2}`);
                if (res2.ok) {
                    const data2 = await res2.json();
                    const existingIds = new Set(allData.map(d => d.id));
                    data2.forEach(d => {
                        if (!existingIds.has(d.id)) allData.push(d);
                    });
                }
            }

            // Filtrar apenas provisões ativas (ignorar sacado e nao_realizado)
            const alerts = [];
            this._alertProvisionsMap = {};

            allData.forEach(p => {
                this._alertProvisionsMap[p.id] = p;
                const st = String(p.status || '').trim().toLowerCase();
                if (st === 'sacado' || st === 'nao_realizado' || st === 'não_realizado' || Boolean(p.not_withdrawn_at)) return;

                // Alerta de provisionamento (pendentes: atrasados + próximos 7 dias)
                if (st === 'pendente' && p.date && p.date <= in7daysStr) {
                    const daysLeft = Math.round((new Date(p.date + 'T00:00:00') - todayMidnight) / 86400000);
                    const [y, m, d] = p.date.split('-');
                    alerts.push({
                        type: 'prov',
                        date: `${d}/${m}/${y}`,
                        daysLeft,
                        description: p.description || '',
                        status: p.status,
                        id: p.id
                    });
                }

                // Alerta de saque (não sacados e não encerrados como não realizado: atrasados + próximos 7 dias)
                if (p.withdrawal_date && p.withdrawal_date <= in7daysStr && st !== 'sacado' && st !== 'nao_realizado' && st !== 'não_realizado' && !p.not_withdrawn_at) {
                    const daysLeft = Math.round((new Date(p.withdrawal_date + 'T00:00:00') - todayMidnight) / 86400000);
                    const [y, m, d] = p.withdrawal_date.split('-');
                    alerts.push({
                        type: 'saque',
                        date: `${d}/${m}/${y}`,
                        daysLeft,
                        description: p.description || '',
                        status: p.status,
                        id: p.id
                    });
                }
            });

            const existingModal = document.getElementById('calendarioAlertModal');
            if (alerts.length > 0) {
                this.showAlertModal(alerts);
            } else if (existingModal) {
                existingModal.classList.remove('active');
            }
        } catch (error) {
            console.error('[Calendario Alertas] Erro ao verificar alertas:', error);
        }
    },

    showAlertModal(alerts) {
        // Ordenar por dias restantes
        alerts.sort((a, b) => a.daysLeft - b.daysLeft);

        let html = '';
        alerts.forEach(a => {
            const isOverdue = a.daysLeft < 0;
            const isUrgent = isOverdue || a.daysLeft <= 2;
            const icon = a.type === 'prov' ? '📋' : '🏦';
            const typeLabel = a.type === 'prov' ? 'Provisionamento' : 'Saque';
            const color = isOverdue ? 'var(--error-color)' : (a.type === 'prov' ? 'var(--warning-color)' : '#9b59b6');
            const urgentStyle = isUrgent ? 'background: rgba(231, 76, 60, 0.1); border-color: var(--error-color);' : '';
            
            let daysText;
            if (isOverdue) daysText = `<strong style="color: var(--error-color);">ATRASADO ${Math.abs(a.daysLeft)} dia(s)!</strong>`;
            else if (a.daysLeft === 0) daysText = '<strong style="color: var(--error-color);">HOJE!</strong>';
            else if (a.daysLeft === 1) daysText = '<strong style="color: var(--error-color);">AMANHÃ!</strong>';
            else daysText = `em <strong>${a.daysLeft} dias</strong>`;

            const quickActionBtn = a.type === 'saque'
                ? `<div style="display: flex; gap: 0.4rem; flex-wrap: wrap;">
                     <button type="button" class="btn btn-success btn-sm" style="padding: 0.25rem 0.6rem; font-size: 0.78rem; white-space: nowrap;" onclick="calendario.openSaqueConfirmModal('${a.id}')">✅ Confirmar Saque</button>
                     <button type="button" class="btn btn-error btn-sm" style="padding: 0.25rem 0.6rem; font-size: 0.78rem; white-space: nowrap;" onclick="calendario.markSaqueNaoRealizado('${a.id}')">🚫 Saque Não Realizado</button>
                   </div>`
                : '';

            html += `
                <div id="calAlertItem_${a.id}_${a.type}" data-cal-alert-item="1" style="padding: 0.75rem; margin-bottom: 0.5rem; border-left: 4px solid ${color}; border-radius: 6px; background: var(--bg-surface); ${urgentStyle}">
                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
                        <div>
                            <span style="font-size: 1.1rem;">${icon}</span>
                            <strong style="color: ${color};">${typeLabel}</strong> — ${a.date} (${daysText})
                        </div>
                        ${quickActionBtn}
                    </div>
                    ${a.description ? `<div style="font-size: 0.85rem; color: var(--text-muted); margin-top: 0.25rem;">${app.escapeHtml(a.description)}</div>` : ''}
                </div>
            `;
        });

        // Criar modal dinâmico
        let modal = document.getElementById('calendarioAlertModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'calendarioAlertModal';
            modal.className = 'modal';
            modal.innerHTML = `
                <div class="modal-content" style="max-width: 550px;">
                    <div class="modal-header">
                        <h3>🔔 Alertas do Calendário</h3>
                        <button class="modal-close" onclick="document.getElementById('calendarioAlertModal').classList.remove('active')">&times;</button>
                    </div>
                    <div class="modal-body" id="calendarioAlertBody"></div>
                    <div class="modal-footer" style="display: flex; gap: 0.5rem; justify-content: flex-end;">
                        <button class="btn btn-secondary" onclick="document.getElementById('calendarioAlertModal').classList.remove('active')">Fechar</button>
                        <button class="btn btn-primary" onclick="document.getElementById('calendarioAlertModal').classList.remove('active'); app.switchTab('calendario');">Ver Calendário</button>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);
        }

        document.getElementById('calendarioAlertBody').innerHTML = `
            <p style="margin-bottom: 0.75rem; color: var(--text-muted);">Você tem <strong>${alerts.length}</strong> evento(s) nos próximos 7 dias:</p>
            ${html}
        `;
        modal.classList.add('active');
    }
};

window.calendario = calendario;
