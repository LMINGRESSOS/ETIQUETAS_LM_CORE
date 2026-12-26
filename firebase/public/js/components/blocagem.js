// Componente de Blocagem - Controle de estoque físico real do Troco (No Cofre + Em Montagem na Rua) vs Previsão Mensal
const blocagem = {
    typeConfig: {
        '2':             { label: 'Tipo 2',        key: 'tipo_2',             color: '#3498db', unitValue: 200 },
        '5':             { label: 'Tipo 5',        key: 'tipo_5',             color: '#9b59b6', unitValue: 300 },
        '10':            { label: 'Tipo 10',       key: 'tipo_10',            color: '#722f37', textColor: '#c0545e', unitValue: 300 },
        'bloco':         { label: 'Bloco (250)',   key: 'tipo_bloco',         color: '#e67e22', unitValue: 250 },
        'moedas':        { label: 'Moedas',        key: 'tipo_moedas',        color: '#f1c40f', unitValue: 50 },
        'moedas_miudas': { label: 'Moedas Miúdas', key: 'tipo_moedas_miudas', color: '#2ecc71', unitValue: 10 }
    },

    currentMonth: '',
    previsao: null,
    lastData: null,
    baixaMode: 'scan',
    baixaScannedCodes: [],

    init() {
        const now = new Date();
        this.currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const monthInput = document.getElementById('blocagemMonth');
        if (monthInput && !monthInput.value) {
            monthInput.value = this.currentMonth;
        }
        this._ensureModals();
    },

    getMonthLabel(monthStr) {
        const [year, month] = monthStr.split('-');
        const months = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
        return `${months[parseInt(month, 10) - 1]} ${year}`;
    },

    async load() {
        this.init();
        const monthInput = document.getElementById('blocagemMonth');
        const selectedMonth = monthInput ? monthInput.value : this.currentMonth;

        try {
            const statusResponse = await app.apiRequest(`/api/blocagem/status?month=${selectedMonth}`);
            if (!statusResponse.ok) {
                const err = await statusResponse.text();
                console.error('Erro ao carregar dados de blocagem:', err);
                document.getElementById('blocagemSummaryCards').innerHTML = `<div style="color: var(--error); padding: 1rem;">Erro ao carregar dados: ${app.escapeHtml(err)}</div>`;
                return;
            }
            const data = await statusResponse.json();
            this.previsao = data.previsao || {};
            const sistemaCounts = data.sistema || {};
            const montadaCounts = data.montada || {};
            const cofreCounts = data.cofre || this._deriveCofre(sistemaCounts, montadaCounts);
            const balancoInfo = data.balanco || null;

            this.lastData = {
                sistema: sistemaCounts,
                cofre: cofreCounts,
                montada: montadaCounts,
                previsao: this.previsao,
                balanco: balancoInfo
            };

            this.render(sistemaCounts, cofreCounts, montadaCounts, balancoInfo, selectedMonth);
        } catch (error) {
            console.error('Erro ao carregar blocagem:', error);
            document.getElementById('blocagemSummaryCards').innerHTML = `<div style="color: var(--error); padding: 1rem;">Falha de conexão: ${app.escapeHtml(error.message)}</div>`;
        }
    },

    _deriveCofre(sistemaCounts, montadaCounts) {
        const cofre = {};
        for (const cfg of Object.values(this.typeConfig)) {
            cofre[cfg.key] = Math.max(0, (sistemaCounts[cfg.key] || 0) - (montadaCounts[cfg.key] || 0));
        }
        return cofre;
    },

    render(sistemaCounts, cofreCounts, montadaCounts, balancoInfo, selectedMonth) {
        const grouped = {};
        let grandTotalSistema = 0;
        let grandTotalCofre = 0;
        let grandTotalMontada = 0;
        let grandTotalPrevisto = 0;

        for (const [type, config] of Object.entries(this.typeConfig)) {
            const qtdMontada = Number(montadaCounts[config.key]) || 0;
            const qtdCofre = cofreCounts[config.key] !== undefined
                ? (Number(cofreCounts[config.key]) || 0)
                : Math.max(0, (Number(sistemaCounts[config.key]) || 0) - qtdMontada);
            const qtdSistema = qtdCofre + qtdMontada;
            const qtdPrevisto = this.previsao ? (Number(this.previsao[config.key]) || 0) : 0;
            const diferenca = qtdSistema - qtdPrevisto;

            grouped[type] = { ...config, qtdSistema, qtdCofre, qtdMontada, qtdPrevisto, diferenca };
            grandTotalSistema += qtdSistema;
            grandTotalCofre += qtdCofre;
            grandTotalMontada += qtdMontada;
            grandTotalPrevisto += qtdPrevisto;
        }

        // Renderizar cards de resumo
        const cardsContainer = document.getElementById('blocagemSummaryCards');
        let cardsHtml = '';

        for (const data of Object.values(grouped)) {
            const diffColor = data.diferenca < 0 ? 'var(--error, #ef4444)' : 'var(--success, #10b981)';
            const diffIcon = data.diferenca < 0 ? '🔴' : '✅';
            const titleColor = data.textColor || data.color;

            cardsHtml += `
                <div style="background: var(--bg-tertiary, #171717); border: 1px solid var(--border-color, #262626); border-radius: 12px; padding: 1.15rem; border-left: 4px solid ${data.color};">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.45rem;">
                        <span style="font-size: 0.82rem; color: ${titleColor}; font-weight: 700; text-transform: uppercase;">${data.label}</span>
                        <span style="font-size: 0.7rem; color: var(--text-muted); font-weight: 600;">NO TROCO</span>
                    </div>
                    <div style="font-size: 2rem; font-weight: 700; color: var(--text-primary); line-height: 1.05;">${data.qtdSistema}</div>
                    <div style="display: flex; flex-direction: column; gap: 0.18rem; margin-top: 0.5rem; padding-top: 0.45rem; border-top: 1px solid var(--border-color, #262626); font-size: 0.78rem;">
                        <div style="display: flex; justify-content: space-between; color: var(--text-secondary);">
                            <span>🏦 No Cofre:</span>
                            <strong>${data.qtdCofre}</strong>
                        </div>
                        <div style="display: flex; justify-content: space-between; color: ${data.qtdMontada > 0 ? '#f59e0b' : 'var(--text-muted)'};">
                            <span>📦 Em Montagem:</span>
                            <strong>${data.qtdMontada}</strong>
                        </div>
                        <div style="display: flex; justify-content: space-between; color: var(--text-muted);">
                            <span>🎯 Previsto:</span>
                            <strong>${data.qtdPrevisto}</strong>
                        </div>
                    </div>
                    <div style="font-size: 0.85rem; font-weight: 700; color: ${diffColor}; margin-top: 0.45rem;">${diffIcon} Dif: ${data.diferenca > 0 ? '+' : ''}${data.diferenca}</div>
                </div>
            `;
        }

        // Card Total Geral
        const grandDiferenca = grandTotalSistema - grandTotalPrevisto;
        cardsHtml += `
            <div style="background: linear-gradient(135deg, var(--primary, #6366f1), #7c3aed); border-radius: 12px; padding: 1.15rem; color: white;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.45rem;">
                    <span style="font-size: 0.82rem; opacity: 0.9; font-weight: 700; text-transform: uppercase;">Total no Troco</span>
                </div>
                <div style="font-size: 2rem; font-weight: 700; line-height: 1.05;">${grandTotalSistema}</div>
                <div style="display: flex; flex-direction: column; gap: 0.18rem; margin-top: 0.5rem; padding-top: 0.45rem; border-top: 1px solid rgba(255,255,255,0.2); font-size: 0.78rem; opacity: 0.95;">
                    <div style="display: flex; justify-content: space-between;">
                        <span>🏦 No Cofre:</span>
                        <strong>${grandTotalCofre}</strong>
                    </div>
                    <div style="display: flex; justify-content: space-between;">
                        <span>📦 Em Montagem:</span>
                        <strong>${grandTotalMontada}</strong>
                    </div>
                    <div style="display: flex; justify-content: space-between;">
                        <span>🎯 Previsto:</span>
                        <strong>${grandTotalPrevisto}</strong>
                    </div>
                </div>
                <div style="font-size: 0.85rem; font-weight: 700; margin-top: 0.45rem;">Dif: ${grandDiferenca > 0 ? '+' : ''}${grandDiferenca}</div>
            </div>
        `;

        cardsContainer.innerHTML = cardsHtml;

        // Info da previsão + info do último balanço do cofre
        const infoEl = document.getElementById('blocagemPrevisaoInfo');
        if (infoEl) {
            let previsaoText = '';
            if (this.previsao && this.previsao.uploaded_at) {
                const date = new Date(this.previsao.uploaded_at);
                previsaoText = `<span style="color: var(--text-muted);">📅 Previsão (${this.getMonthLabel(selectedMonth)}) importada em ${date.toLocaleDateString('pt-BR')} por <strong>${app.escapeHtml(this.previsao.uploaded_by || '—')}</strong></span>`;
            } else {
                previsaoText = `<span style="color: var(--warning, #f59e0b);">⚠️ Nenhuma previsão importada para ${this.getMonthLabel(selectedMonth)}</span>`;
            }

            let balancoText = '';
            if (balancoInfo && balancoInfo.calibrated_at) {
                const bDate = new Date(balancoInfo.calibrated_at);
                const dateFmt = `${bDate.toLocaleDateString('pt-BR')} às ${bDate.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
                balancoText = `<span style="color: var(--success, #10b981);">⚖️ Último balanço do cofre: <strong>${dateFmt}</strong> por <strong>${app.escapeHtml(balancoInfo.calibrated_by || '—')}</strong></span>`;
            } else {
                balancoText = `<span style="color: var(--text-secondary);">💡 Use <strong>⚖️ Balanço do Cofre</strong> para sincronizar a gaveta física e <strong>📦 Baixa no Cofre</strong> quando abrir pacotes.</span>`;
            }

            infoEl.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem; font-size: 0.82rem; background: var(--bg-tertiary, #171717); border: 1px solid var(--border-color, #262626); padding: 0.65rem 1rem; border-radius: 8px;">
                    ${previsaoText}
                    ${balancoText}
                </div>
            `;
        }

        // Renderizar tabela detalhada
        const tbody = document.getElementById('blocagemTableBody');
        const tfoot = document.getElementById('blocagemTableFoot');

        let tableHtml = '';
        for (const data of Object.values(grouped)) {
            const diffColor = data.diferenca < 0 ? 'color: var(--error, #ef4444)' : 'color: var(--success, #10b981)';
            const diffIcon = data.diferenca < 0 ? '🔴' : '✅';

            tableHtml += `
                <tr>
                    <td>
                        <span style="display: inline-block; width: 12px; height: 12px; border-radius: 50%; background: ${data.color}; margin-right: 0.5rem; vertical-align: middle;"></span>
                        <strong>${data.label}</strong>
                    </td>
                    <td style="text-align: center; font-size: 1.05rem; font-weight: 700; color: var(--text-secondary);">${data.qtdCofre}</td>
                    <td style="text-align: center; font-size: 1.05rem; font-weight: 700; color: ${data.qtdMontada > 0 ? '#f59e0b' : 'var(--text-muted)'};">${data.qtdMontada}</td>
                    <td style="text-align: center; font-size: 1.15rem; font-weight: 700; color: var(--text-primary);">${data.qtdSistema}</td>
                    <td style="text-align: center; font-size: 1.05rem; font-weight: 700;">${data.qtdPrevisto}</td>
                    <td style="text-align: center; font-weight: 700; ${diffColor}">${diffIcon} ${data.diferenca > 0 ? '+' : ''}${data.diferenca}</td>
                </tr>
            `;
        }
        tbody.innerHTML = tableHtml;

        const grandDiffColor = grandDiferenca < 0 ? 'color: var(--error, #ef4444)' : 'color: var(--success, #10b981)';
        tfoot.innerHTML = `
            <tr style="font-weight: 700; background: var(--bg-secondary, #0a0a0a); border-top: 2px solid var(--primary, #6366f1);">
                <td>Total</td>
                <td style="text-align: center; font-size: 1.05rem;">${grandTotalCofre}</td>
                <td style="text-align: center; font-size: 1.05rem; color: ${grandTotalMontada > 0 ? '#f59e0b' : 'var(--text-muted)'};">${grandTotalMontada}</td>
                <td style="text-align: center; font-size: 1.15rem;">${grandTotalSistema}</td>
                <td style="text-align: center; font-size: 1.05rem;">${grandTotalPrevisto}</td>
                <td style="text-align: center; font-size: 1.05rem; ${grandDiffColor}">${grandDiferenca > 0 ? '+' : ''}${grandDiferenca}</td>
            </tr>
        `;
    },

    // === Modais de Balanço do Cofre e Baixa de Pacote (anexados direto ao document.body) ===
    _ensureModals() {
        if (!document.getElementById('blocagemBalancoModal')) {
            const balancoModal = document.createElement('div');
            balancoModal.id = 'blocagemBalancoModal';
            balancoModal.className = 'modal';
            balancoModal.innerHTML = `
                <div class="modal-content" style="max-width: 620px;">
                    <div class="modal-header">
                        <h2>⚖️ Balanço Físico do Cofre / Gaveta</h2>
                        <button class="close-btn no-cooldown" onclick="blocagem.closeBalancoModal()">&times;</button>
                    </div>
                    <p style="color: var(--text-muted); font-size: 0.88rem; margin-bottom: 1rem;">
                        Informe quantos pacotes fechados estão fisicamente guardados no <strong>Cofre / Gaveta</strong> agora. Os pacotes <strong>Em Montagem (na rua)</strong> são somados automaticamente ao Total no Troco.
                    </p>
                    <div style="display: flex; gap: 0.5rem; margin-bottom: 0.9rem; flex-wrap: wrap;">
                        <button type="button" class="btn btn-secondary no-cooldown" style="font-size: 0.8rem; padding: 0.35rem 0.75rem;" onclick="blocagem.zeroBalancoInputs()">🧹 Zerar Tudo no Cofre</button>
                        <button type="button" class="btn btn-secondary no-cooldown" style="font-size: 0.8rem; padding: 0.35rem 0.75rem;" onclick="blocagem.resetBalancoInputs()">↩️ Restaurar Contagem Atual</button>
                    </div>
                    <div style="overflow-x: auto; border: 1px solid var(--border-color, #262626); border-radius: 8px; margin-bottom: 1rem;">
                        <table style="margin: 0; width: 100%;">
                            <thead>
                                <tr>
                                    <th>Tipo</th>
                                    <th style="text-align: center;">Qtd. no Cofre</th>
                                    <th style="text-align: center;">+ Em Montagem</th>
                                    <th style="text-align: center;">= Total no Troco</th>
                                </tr>
                            </thead>
                            <tbody id="blocagemBalancoRows"></tbody>
                        </table>
                    </div>
                    <div class="input-group" style="margin-bottom: 1.25rem;">
                        <label style="font-size: 0.85rem; color: var(--text-secondary);">Observação (opcional)</label>
                        <input type="text" id="blocagemBalancoNotes" class="form-control" placeholder="Ex: CONFERÊNCIA FÍSICA DO COFRE" maxlength="250">
                    </div>
                    <div style="display: flex; gap: 0.75rem; justify-content: flex-end;">
                        <button type="button" class="btn btn-secondary no-cooldown" onclick="blocagem.closeBalancoModal()">Cancelar</button>
                        <button type="button" class="btn btn-primary" onclick="blocagem.saveBalanco()">✅ Salvar Balanço</button>
                    </div>
                </div>
            `;
            document.body.appendChild(balancoModal);
        }

        if (!document.getElementById('blocagemBaixaModal')) {
            const baixaModal = document.createElement('div');
            baixaModal.id = 'blocagemBaixaModal';
            baixaModal.className = 'modal';
            baixaModal.innerHTML = `
                <div class="modal-content" style="max-width: 580px;">
                    <div class="modal-header">
                        <h2>📦 Baixa de Pacote no Cofre</h2>
                        <button class="close-btn no-cooldown" onclick="blocagem.closeBaixaModal()">&times;</button>
                    </div>
                    <p style="color: var(--text-muted); font-size: 0.88rem; margin-bottom: 0.9rem;">
                        Registre pacotes que foram abertos/desmanchados no cofre (para depósito, pagamento, troca de notas ou descarte de etiqueta).
                    </p>
                    <div style="display: flex; gap: 0.5rem; margin-bottom: 1rem;">
                        <button type="button" id="btnBaixaTabScan" class="btn btn-primary no-cooldown" style="flex: 1; padding: 0.45rem;" onclick="blocagem.switchBaixaTab('scan')">🔫 Bipar Etiqueta(s)</button>
                        <button type="button" id="btnBaixaTabQty" class="btn btn-secondary no-cooldown" style="flex: 1; padding: 0.45rem;" onclick="blocagem.switchBaixaTab('qty')">🔢 Por Quantidade</button>
                    </div>

                    <div id="blocagemBaixaScanPane">
                        <div style="display: flex; gap: 0.5rem; margin-bottom: 0.75rem;">
                            <input type="text" id="blocagemBaixaScanInput" class="form-control" placeholder="Bipe o QR/código ou digite o #ID da etiqueta e tecle Enter..." autocomplete="off" onkeydown="if(event.key==='Enter'){event.preventDefault(); blocagem.addBaixaCode();}">
                            <button type="button" class="btn btn-secondary no-cooldown" onclick="blocagem.addBaixaCode()">+ Adicionar</button>
                        </div>
                        <div id="blocagemBaixaScannedList" style="max-height: 180px; overflow-y: auto; border: 1px solid var(--border-color, #262626); border-radius: 8px; padding: 0.6rem; background: var(--bg-tertiary, #171717); margin-bottom: 1rem; font-size: 0.85rem;"></div>
                    </div>

                    <div id="blocagemBaixaQtyPane" style="display: none; margin-bottom: 1rem;">
                        <div style="overflow-x: auto; border: 1px solid var(--border-color, #262626); border-radius: 8px;">
                            <table style="margin: 0; width: 100%;">
                                <thead>
                                    <tr>
                                        <th>Tipo</th>
                                        <th style="text-align: center;">Disponível no Cofre</th>
                                        <th style="text-align: center;">Qtd. a Dar Baixa</th>
                                    </tr>
                                </thead>
                                <tbody id="blocagemBaixaQtyRows"></tbody>
                            </table>
                        </div>
                    </div>

                    <div class="input-group" style="margin-bottom: 1.25rem;">
                        <label style="font-size: 0.85rem; color: var(--text-secondary);">Motivo da Baixa</label>
                        <input type="text" id="blocagemBaixaReason" class="form-control" placeholder="Ex: DEPÓSITO BANCÁRIO / TROCA DE NOTAS / PACOTE ABERTO" maxlength="250">
                    </div>

                    <div style="display: flex; gap: 0.75rem; justify-content: flex-end;">
                        <button type="button" class="btn btn-secondary no-cooldown" onclick="blocagem.closeBaixaModal()">Cancelar</button>
                        <button type="button" class="btn btn-primary" onclick="blocagem.submitBaixa()">✅ Confirmar Baixa</button>
                    </div>
                </div>
            `;
            document.body.appendChild(baixaModal);
        }
    },

    openBalancoModal() {
        this._ensureModals();
        if (!this.lastData) {
            this.load().then(() => this.openBalancoModal());
            return;
        }
        this.resetBalancoInputs();
        const notesEl = document.getElementById('blocagemBalancoNotes');
        if (notesEl) notesEl.value = '';
        document.getElementById('blocagemBalancoModal').classList.add('active');
    },

    closeBalancoModal() {
        const modal = document.getElementById('blocagemBalancoModal');
        if (modal) modal.classList.remove('active');
    },

    resetBalancoInputs() {
        const cofre = (this.lastData && this.lastData.cofre) ? this.lastData.cofre : {};
        const montada = (this.lastData && this.lastData.montada) ? this.lastData.montada : {};
        const tbody = document.getElementById('blocagemBalancoRows');
        if (!tbody) return;

        let html = '';
        for (const cfg of Object.values(this.typeConfig)) {
            const cVal = Number(cofre[cfg.key]) || 0;
            const mVal = Number(montada[cfg.key]) || 0;
            html += `
                <tr>
                    <td>
                        <span style="display: inline-block; width: 10px; height: 10px; border-radius: 50%; background: ${cfg.color}; margin-right: 0.45rem;"></span>
                        <strong>${cfg.label}</strong>
                    </td>
                    <td style="text-align: center;">
                        <input type="number" min="0" step="1" id="balancoInput_${cfg.key}" value="${cVal}"
                            class="form-control" style="width: 95px; margin: 0 auto; text-align: center; font-weight: 700; padding: 0.35rem;"
                            oninput="blocagem.updateBalancoPreviewRow('${cfg.key}', ${mVal})">
                    </td>
                    <td style="text-align: center; font-weight: 700; color: ${mVal > 0 ? '#f59e0b' : 'var(--text-muted)'};">+ ${mVal}</td>
                    <td style="text-align: center; font-weight: 700; font-size: 1.05rem; color: var(--text-primary);" id="balancoTotal_${cfg.key}">${cVal + mVal}</td>
                </tr>
            `;
        }
        tbody.innerHTML = html;
    },

    zeroBalancoInputs() {
        const montada = (this.lastData && this.lastData.montada) ? this.lastData.montada : {};
        for (const cfg of Object.values(this.typeConfig)) {
            const input = document.getElementById(`balancoInput_${cfg.key}`);
            const mVal = Number(montada[cfg.key]) || 0;
            if (input) {
                input.value = '0';
                this.updateBalancoPreviewRow(cfg.key, mVal);
            }
        }
    },

    updateBalancoPreviewRow(key, montadaVal) {
        const input = document.getElementById(`balancoInput_${key}`);
        const totalEl = document.getElementById(`balancoTotal_${key}`);
        if (!input || !totalEl) return;
        const cVal = Math.max(0, parseInt(input.value, 10) || 0);
        totalEl.textContent = String(cVal + montadaVal);
    },

    async saveBalanco() {
        const payload = {};
        for (const cfg of Object.values(this.typeConfig)) {
            const input = document.getElementById(`balancoInput_${cfg.key}`);
            const val = input ? parseInt(input.value, 10) : 0;
            if (Number.isNaN(val) || val < 0) {
                alert(`Informe uma quantidade válida (>= 0) para ${cfg.label}.`);
                return;
            }
            payload[cfg.key] = val;
        }
        const notesEl = document.getElementById('blocagemBalancoNotes');
        payload.notes = notesEl ? notesEl.value.trim() : '';

        try {
            const response = await app.apiRequest('/api/blocagem/balanco', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                const err = await response.json().catch(() => ({}));
                alert('Erro ao salvar balanço: ' + (err.error || 'Erro desconhecido'));
                return;
            }

            if (app.invalidateCacheFor) app.invalidateCacheFor('/api/blocagem');
            this.closeBalancoModal();
            if (typeof utils !== 'undefined' && utils.showToast) {
                utils.showToast('Balanço do cofre atualizado com sucesso!', 'success');
            }
            await this.load();
        } catch (error) {
            console.error('Erro ao salvar balanço:', error);
            alert('Falha ao salvar balanço: ' + (error.message || 'Erro desconhecido'));
        }
    },

    openBaixaModal() {
        this._ensureModals();
        if (!this.lastData) {
            this.load().then(() => this.openBaixaModal());
            return;
        }
        this.baixaScannedCodes = [];
        this.renderBaixaScannedList();
        this.renderBaixaQtyRows();
        const reasonEl = document.getElementById('blocagemBaixaReason');
        if (reasonEl) reasonEl.value = '';
        this.switchBaixaTab('scan');
        document.getElementById('blocagemBaixaModal').classList.add('active');
        setTimeout(() => {
            const scanInput = document.getElementById('blocagemBaixaScanInput');
            if (scanInput) scanInput.focus();
        }, 80);
    },

    closeBaixaModal() {
        const modal = document.getElementById('blocagemBaixaModal');
        if (modal) modal.classList.remove('active');
    },

    switchBaixaTab(mode) {
        this.baixaMode = mode === 'qty' ? 'qty' : 'scan';
        const scanPane = document.getElementById('blocagemBaixaScanPane');
        const qtyPane = document.getElementById('blocagemBaixaQtyPane');
        const btnScan = document.getElementById('btnBaixaTabScan');
        const btnQty = document.getElementById('btnBaixaTabQty');

        if (this.baixaMode === 'scan') {
            if (scanPane) scanPane.style.display = 'block';
            if (qtyPane) qtyPane.style.display = 'none';
            if (btnScan) btnScan.className = 'btn btn-primary no-cooldown';
            if (btnQty) btnQty.className = 'btn btn-secondary no-cooldown';
            setTimeout(() => {
                const scanInput = document.getElementById('blocagemBaixaScanInput');
                if (scanInput) scanInput.focus();
            }, 50);
        } else {
            if (scanPane) scanPane.style.display = 'none';
            if (qtyPane) qtyPane.style.display = 'block';
            if (btnScan) btnScan.className = 'btn btn-secondary no-cooldown';
            if (btnQty) btnQty.className = 'btn btn-primary no-cooldown';
        }
    },

    addBaixaCode() {
        const input = document.getElementById('blocagemBaixaScanInput');
        if (!input) return;
        const raw = input.value.trim().replace(/^#/, '');
        if (!raw) return;

        if (!this.baixaScannedCodes.includes(raw)) {
            this.baixaScannedCodes.unshift(raw);
        }
        input.value = '';
        this.renderBaixaScannedList();
        input.focus();
    },

    removeBaixaCode(idx) {
        this.baixaScannedCodes.splice(idx, 1);
        this.renderBaixaScannedList();
    },

    renderBaixaScannedList() {
        const container = document.getElementById('blocagemBaixaScannedList');
        if (!container) return;

        if (this.baixaScannedCodes.length === 0) {
            container.innerHTML = `<div style="color: var(--text-muted); text-align: center; padding: 0.75rem;">Nenhuma etiqueta bipada ainda.</div>`;
            return;
        }

        let html = `<div style="margin-bottom: 0.4rem; color: var(--text-secondary); font-weight: 600;">Etiquetas na fila (${this.baixaScannedCodes.length}):</div>`;
        this.baixaScannedCodes.forEach((code, idx) => {
            html += `
                <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.35rem 0.5rem; background: var(--bg-secondary, #0a0a0a); border-radius: 6px; margin-bottom: 0.3rem;">
                    <span style="font-family: monospace; font-weight: 600;">${app.escapeHtml(code)}</span>
                    <button type="button" class="btn btn-secondary no-cooldown" style="padding: 0.15rem 0.5rem; font-size: 0.75rem; color: var(--error, #ef4444);" onclick="blocagem.removeBaixaCode(${idx})">Remover</button>
                </div>
            `;
        });
        container.innerHTML = html;
    },

    renderBaixaQtyRows() {
        const cofre = (this.lastData && this.lastData.cofre) ? this.lastData.cofre : {};
        const tbody = document.getElementById('blocagemBaixaQtyRows');
        if (!tbody) return;

        let html = '';
        for (const cfg of Object.values(this.typeConfig)) {
            const cVal = Number(cofre[cfg.key]) || 0;
            html += `
                <tr>
                    <td>
                        <span style="display: inline-block; width: 10px; height: 10px; border-radius: 50%; background: ${cfg.color}; margin-right: 0.45rem;"></span>
                        <strong>${cfg.label}</strong>
                    </td>
                    <td style="text-align: center; font-weight: 700; color: var(--text-secondary);">${cVal}</td>
                    <td style="text-align: center;">
                        <input type="number" min="0" max="${cVal}" step="1" id="baixaQty_${cfg.key}" value="0"
                            class="form-control" style="width: 90px; margin: 0 auto; text-align: center; font-weight: 700; padding: 0.3rem;"
                            ${cVal === 0 ? 'disabled' : ''}>
                    </td>
                </tr>
            `;
        }
        tbody.innerHTML = html;
    },

    async submitBaixa() {
        const reasonEl = document.getElementById('blocagemBaixaReason');
        const reason = reasonEl ? reasonEl.value.trim() : '';
        const payload = { reason: reason || 'DESMANCHE NO COFRE' };

        if (this.baixaMode === 'scan') {
            // Se o usuário digitou/bipou algo no campo e clicou direto em Confirmar sem teclar Enter, incluir também
            const pendingInput = document.getElementById('blocagemBaixaScanInput');
            if (pendingInput && pendingInput.value.trim()) {
                this.addBaixaCode();
            }
            if (this.baixaScannedCodes.length === 0) {
                alert('Bipe ou informe pelo menos uma etiqueta para dar baixa.');
                return;
            }
            payload.codes = [...this.baixaScannedCodes];
        } else {
            const quantities = {};
            let totalQty = 0;
            for (const cfg of Object.values(this.typeConfig)) {
                const input = document.getElementById(`baixaQty_${cfg.key}`);
                const q = input ? (parseInt(input.value, 10) || 0) : 0;
                if (q > 0) {
                    quantities[cfg.key] = q;
                    totalQty += q;
                }
            }
            if (totalQty <= 0) {
                alert('Informe a quantidade de pacotes a dar baixa em pelo menos um tipo.');
                return;
            }
            payload.quantities = quantities;
        }

        try {
            const response = await app.apiRequest('/api/blocagem/baixa', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            const result = await response.json().catch(() => ({}));
            if (!response.ok) {
                alert('Erro ao registrar baixa: ' + (result.error || 'Erro desconhecido'));
                return;
            }

            if (app.invalidateCacheFor) app.invalidateCacheFor('/api/blocagem');
            this.closeBaixaModal();
            await this.load();

            if (Array.isArray(result.errors) && result.errors.length > 0) {
                alert(`Baixa processada (${result.processedCount || 0} pacote(s)), porém com avisos:\n\n- ${result.errors.join('\n- ')}`);
            } else if (typeof utils !== 'undefined' && utils.showToast) {
                utils.showToast(`Baixa de ${result.processedCount || 0} pacote(s) registrada no cofre!`, 'success');
            }
        } catch (error) {
            console.error('Erro ao registrar baixa:', error);
            alert('Falha ao registrar baixa: ' + (error.message || 'Erro desconhecido'));
        }
    },

    // === Upload de Excel (Previsão Mensal) ===
    openUpload() {
        document.getElementById('blocagemExcelInput').click();
    },

    async handleExcelUpload(event) {
        const file = event.target.files[0];
        if (!file) return;

        try {
            const data = await this.readExcel(file);
            if (!data || data.length === 0) {
                alert('Nenhum dado válido encontrado na planilha.');
                return;
            }

            this.showUploadPreview(data);
        } catch (error) {
            console.error('Erro ao ler Excel:', error);
            alert('Erro ao ler o arquivo Excel. Verifique o formato.\n\nUse o modelo padrão clicando em "📥 Baixar Modelo".');
        }

        event.target.value = '';
    },

    readExcel(file) {
        return new Promise(async (resolve, reject) => {
            try { await loadXLSX(); } catch (e) { return reject('Erro ao carregar biblioteca XLSX'); }
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const data = new Uint8Array(e.target.result);
                    const workbook = XLSX.read(data, { type: 'array' });
                    const sheet = workbook.Sheets[workbook.SheetNames[0]];
                    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });

                    const headerMap = {};
                    const headerRow = rows[0];
                    if (!headerRow) return resolve([]);

                    for (let i = 0; i < headerRow.length; i++) {
                        const colName = String(headerRow[i] || '')
                            .toLowerCase()
                            .normalize('NFD')
                            .replace(/[\u0300-\u036f]/g, '')
                            .trim();
                        if (colName === 'mes' || colName === 'month') headerMap.month = i;
                        else if (colName === '2' || colName === 'tipo 2') headerMap.tipo_2 = i;
                        else if (colName === '5' || colName === 'tipo 5') headerMap.tipo_5 = i;
                        else if (colName === '10' || colName === 'tipo 10') headerMap.tipo_10 = i;
                        else if (colName === 'bloco' || colName.includes('bloco')) headerMap.tipo_bloco = i;
                        else if (colName === 'moedas_miudas' || colName.includes('miuda')) headerMap.tipo_moedas_miudas = i;
                        else if (colName === 'moedas' || colName.includes('moeda')) headerMap.tipo_moedas = i;
                    }

                    if (headerMap.month === undefined) {
                        return reject(new Error('Coluna Mês não encontrada'));
                    }

                    const previsoes = [];

                    for (let i = 1; i < rows.length; i++) {
                        const row = rows[i];
                        if (!row || row.length === 0) continue;

                        let monthVal = String(row[headerMap.month]).trim();
                        if (!monthVal) continue;

                        let month = null;
                        if (/^\d{4}-\d{2}$/.test(monthVal)) {
                            month = monthVal;
                        } else if (/^\d{2}\/\d{4}$/.test(monthVal)) {
                            const [mm, yyyy] = monthVal.split('/');
                            month = `${yyyy}-${mm}`;
                        } else {
                            continue;
                        }

                        const tipo_2 = parseInt(row[headerMap.tipo_2], 10) || 0;
                        const tipo_5 = parseInt(row[headerMap.tipo_5], 10) || 0;
                        const tipo_10 = parseInt(row[headerMap.tipo_10], 10) || 0;
                        const tipo_bloco = parseInt(row[headerMap.tipo_bloco], 10) || 0;
                        const tipo_moedas = parseInt(row[headerMap.tipo_moedas], 10) || 0;
                        const tipo_moedas_miudas = parseInt(row[headerMap.tipo_moedas_miudas], 10) || 0;

                        if (tipo_2 > 0 || tipo_5 > 0 || tipo_10 > 0 || tipo_bloco > 0 || tipo_moedas > 0 || tipo_moedas_miudas > 0) {
                            previsoes.push({ month, tipo_2, tipo_5, tipo_10, tipo_bloco, tipo_moedas, tipo_moedas_miudas });
                        }
                    }

                    resolve(previsoes);
                } catch (err) {
                    reject(err);
                }
            };
            reader.onerror = reject;
            reader.readAsArrayBuffer(file);
        });
    },

    showUploadPreview(previsoes) {
        const msg = `Identificadas previsões para ${previsoes.length} meses na planilha.\n\n` +
            `Deseja salvar e substituir as previsões no sistema para estes meses?`;

        if (confirm(msg)) {
            this.savePrevisaoBatch(previsoes);
        }
    },

    // === Download do Modelo ===
    async downloadTemplate() {
        await loadXLSX();
        const monthInput = document.getElementById('blocagemMonth');
        const selectedMonth = monthInput ? monthInput.value : this.currentMonth;
        const year = selectedMonth.split('-')[0];

        const templateData = [
            ['Mês', 'Tipo 2', 'Tipo 5', 'Tipo 10', 'Bloco', 'Moedas', 'Moedas Miúdas']
        ];

        for (let m = 1; m <= 12; m++) {
            const monthStr = `${year}-${String(m).padStart(2, '0')}`;
            templateData.push([monthStr, 0, 0, 0, 0, 0, 0]);
        }

        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet(templateData);
        ws['!cols'] = [{ wch: 15 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 15 }];

        XLSX.utils.book_append_sheet(wb, ws, 'Previsão Anual');
        XLSX.writeFile(wb, `modelo_blocagem_anual_${year}.xlsx`);
    },

    async savePrevisaoBatch(previsoes) {
        try {
            const response = await app.apiRequest('/api/blocagem/previsao', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(previsoes)
            });

            if (response.ok) {
                alert('Previsões salvas com sucesso!');
                this.load();
            } else {
                const err = await response.json();
                alert('Erro ao salvar: ' + (err.error || 'Erro desconhecido'));
            }
        } catch (error) {
            console.error('Erro ao salvar previsão:', error);
            alert('Falha ao salvar previsão: ' + (error.message || 'Erro desconhecido'));
        }
    }
};
