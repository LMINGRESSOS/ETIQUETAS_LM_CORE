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
    auditoriaScannedLabels: [],
    auditoriaTypeFilter: null,
    _auditoriaCatalogById: new Map(),
    _auditoriaCatalogByCode: new Map(),
    _auditoriaCatalogPromise: null,
    _auditoriaSubmitting: false,
    _audioCtx: null,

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
                if (balancoInfo.mode === 'auditoria') {
                    balancoText = `<span style="color: var(--success, #10b981);">🔍 Última auditoria por leitura: <strong>${dateFmt}</strong> por <strong>${app.escapeHtml(balancoInfo.calibrated_by || '—')}</strong></span>`;
                } else {
                    balancoText = `<span style="color: var(--success, #10b981);">⚖️ Último balanço do cofre: <strong>${dateFmt}</strong> por <strong>${app.escapeHtml(balancoInfo.calibrated_by || '—')}</strong></span>`;
                }
            } else {
                balancoText = `<span style="color: var(--text-secondary);">💡 Use <strong>🔍 Auditoria</strong> para zerar e ler apenas etiquetas reais, <strong>⚖️ Balanço</strong> ou <strong>📦 Baixa</strong>.</span>`;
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

        if (!document.getElementById('blocagemAuditoriaModal')) {
            const auditoriaModal = document.createElement('div');
            auditoriaModal.id = 'blocagemAuditoriaModal';
            auditoriaModal.className = 'modal';
            auditoriaModal.innerHTML = `
                <div class="modal-content" style="max-width: 860px; width: 95%;">
                    <div class="modal-header">
                        <h2>🔍 Auditoria de Blocagem</h2>
                        <button class="close-btn no-cooldown" onclick="blocagem.closeAuditoriaModal()">&times;</button>
                    </div>

                    <div style="background: rgba(245, 158, 11, 0.12); border: 1px solid rgba(245, 158, 11, 0.35); border-left: 4px solid #f59e0b; border-radius: 8px; padding: 0.75rem 1rem; margin-bottom: 1rem; font-size: 0.85rem; color: var(--text-primary); line-height: 1.4;">
                        Ao finalizar a auditoria, o sistema <strong>zera o módulo de Blocagem</strong>, contabiliza <strong>somente as etiquetas lidas abaixo</strong> e altera o status de <strong>todas as demais etiquetas não lidas</strong> para <strong>Consumidas</strong>.
                    </div>

                    <div style="border: 2px dashed var(--primary, #6366f1); border-radius: 10px; background: var(--bg-tertiary, #171717); padding: 0.85rem; margin-bottom: 0.65rem;">
                        <div style="display: flex; gap: 0.5rem; align-items: center;">
                            <input type="text" id="blocagemAuditoriaScanInput" class="form-control"
                                placeholder="Clique aqui e bipe o QR Code ou digite o #ID / código da etiqueta e tecle Enter..."
                                style="flex: 1; font-size: 1rem; font-weight: 700; padding: 0.6rem 0.85rem;"
                                autocomplete="off"
                                onkeydown="if(event.key==='Enter'){event.preventDefault(); blocagem.handleAuditoriaScanSubmit();}">
                            <button type="button" class="btn btn-primary no-cooldown" style="padding: 0.6rem 1.1rem; font-weight: 700; white-space: nowrap;" onclick="blocagem.handleAuditoriaScanSubmit()">+ Ler Etiqueta</button>
                        </div>
                        <div id="blocagemAuditoriaFeedback" style="margin-top: 0.5rem; min-height: 1.25rem; font-size: 0.83rem; color: var(--text-muted);">
                            Pronto para leitura. Bipe as etiquetas físicas que devem permanecer na Blocagem.
                        </div>
                    </div>

                    <div id="blocagemAuditoriaSummaryGrid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 0.5rem; margin-bottom: 0.9rem;"></div>

                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.5rem;">
                        <div style="font-size: 0.92rem; font-weight: 700; color: var(--text-primary);">
                            Etiquetas Lidas (<span id="blocagemAuditoriaCount">0</span>)
                            <span id="blocagemAuditoriaActiveFilterBadge" style="display: none; font-size: 0.75rem; margin-left: 0.4rem; padding: 0.15rem 0.5rem; border-radius: 999px; background: var(--bg-tertiary, #171717); border: 1px solid var(--border-color, #262626); cursor: pointer;" onclick="blocagem.setAuditoriaTypeFilter(null)"></span>
                        </div>
                        <div style="display: flex; gap: 0.5rem; align-items: center;">
                            <input type="text" id="blocagemAuditoriaSearch" class="form-control" placeholder="🔍 Filtrar lidas..." style="width: 175px; padding: 0.3rem 0.6rem; font-size: 0.82rem;" oninput="blocagem.renderAuditoriaList()">
                            <button type="button" class="btn btn-secondary no-cooldown" style="padding: 0.3rem 0.65rem; font-size: 0.8rem;" onclick="blocagem.clearAuditoriaList()">🧹 Limpar Lista</button>
                        </div>
                    </div>

                    <div style="max-height: 230px; overflow-y: auto; border: 1px solid var(--border-color, #262626); border-radius: 8px; background: var(--bg-tertiary, #171717); margin-bottom: 0.9rem;">
                        <table style="margin: 0; width: 100%; font-size: 0.86rem;">
                            <thead>
                                <tr style="position: sticky; top: 0; background: var(--bg-secondary, #0a0a0a); z-index: 1;">
                                    <th style="padding: 0.45rem 0.6rem; text-align: center; width: 50px;">#</th>
                                    <th style="padding: 0.45rem 0.6rem;">ID / Código</th>
                                    <th style="padding: 0.45rem 0.6rem;">Tipo</th>
                                    <th style="padding: 0.45rem 0.6rem; text-align: right;">Valor</th>
                                    <th style="padding: 0.45rem 0.6rem; text-align: center; width: 90px;">Ação</th>
                                </tr>
                            </thead>
                            <tbody id="blocagemAuditoriaTableBody"></tbody>
                        </table>
                    </div>

                    <div id="blocagemAuditoriaMountedBox" style="display: none; background: var(--bg-tertiary, #171717); border: 1px solid var(--border-color, #262626); border-radius: 8px; padding: 0.65rem 0.85rem; margin-bottom: 0.85rem;">
                        <label style="display: flex; align-items: flex-start; gap: 0.55rem; cursor: pointer; margin: 0; font-size: 0.84rem; color: var(--text-primary);">
                            <input type="checkbox" id="blocagemAuditoriaKeepMounted" style="margin-top: 0.2rem; cursor: pointer;">
                            <span>
                                Preservar ativas as <strong id="blocagemAuditoriaMountedQty" style="color: #f59e0b;">0</strong> etiqueta(s) que estão atualmente <strong>Em Montagem (na rua)</strong>
                                <small style="display: block; color: var(--text-muted); margin-top: 0.15rem;">Desmarcado (padrão): zera 100% da Blocagem, contabiliza somente as etiquetas lidas acima e muda todas as demais para consumidas.</small>
                            </span>
                        </label>
                    </div>

                    <div class="input-group" style="margin-bottom: 1.1rem;">
                        <label style="font-size: 0.82rem; color: var(--text-secondary);">Observação da Auditoria (opcional)</label>
                        <input type="text" id="blocagemAuditoriaNotes" class="form-control" placeholder="Ex: AUDITORIA COMPLETA POR LEITURA DE ETIQUETAS" maxlength="250">
                    </div>

                    <div style="display: flex; gap: 0.75rem; justify-content: flex-end; flex-wrap: wrap;">
                        <button type="button" class="btn btn-secondary no-cooldown" onclick="blocagem.closeAuditoriaModal()">Cancelar</button>
                        <button type="button" id="btnSubmitAuditoria" class="btn no-cooldown" style="background: linear-gradient(135deg, #10b981, #059669); color: #ffffff; font-weight: 700; border: none; padding: 0.55rem 1.25rem;" onclick="blocagem.submitAuditoria()">✅ Finalizar Auditoria</button>
                    </div>
                </div>
            `;
            document.body.appendChild(auditoriaModal);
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

    // === Auditoria da Blocagem (Zerar + Contabilizar somente etiquetas lidas + Demais -> Consumidas) ===
    _normalizeNoteType(noteType) {
        const t = String(noteType || '').toLowerCase().trim();
        if (t === '2' || t === 'tipo_2') return '2';
        if (t === '5' || t === 'tipo_5') return '5';
        if (t === '10' || t === 'tipo_10') return '10';
        if (t === 'bloco' || t === 'tipo_bloco') return 'bloco';
        if (t === 'moedas' || t === 'tipo_moedas') return 'moedas';
        if (t === 'moedas_miudas' || t === 'moedas miudas' || t === 'moedas miúdas' || t === 'tipo_moedas_miudas') return 'moedas_miudas';
        return null;
    },

    _ingestAuditoriaCatalog(list) {
        if (!Array.isArray(list)) return;
        this._auditoriaCatalogById = new Map();
        this._auditoriaCatalogByCode = new Map();
        for (const item of list) {
            if (!item || item.deleted_at) continue;
            this._upsertAuditoriaCatalogItem(item);
        }
    },

    _upsertAuditoriaCatalogItem(item) {
        if (!item || item.id === undefined || item.id === null) return;
        const idStr = String(Number(item.id));
        this._auditoriaCatalogById.set(idStr, item);
        if (item.code) {
            this._auditoriaCatalogByCode.set(String(item.code).trim().toLowerCase(), item);
        }
    },

    async _prefetchAuditoriaCatalog() {
        // Semear imediatamente de caches já carregados em Montagem/Desmontagem se existirem
        if (this._auditoriaCatalogById.size === 0) {
            if (typeof montagem !== 'undefined' && Array.isArray(montagem.labelsCache) && montagem.labelsCache.length > 0) {
                this._ingestAuditoriaCatalog(montagem.labelsCache);
            } else if (typeof desmontagem !== 'undefined' && Array.isArray(desmontagem.labelsCache) && desmontagem.labelsCache.length > 0) {
                this._ingestAuditoriaCatalog(desmontagem.labelsCache);
            }
        }

        if (this._auditoriaCatalogPromise) return this._auditoriaCatalogPromise;
        this._auditoriaCatalogPromise = app.apiRequest('/api/labels?view=montagem')
            .then(res => (res && res.ok) ? res.json() : null)
            .then(data => {
                if (Array.isArray(data)) {
                    this._ingestAuditoriaCatalog(data);
                }
                return data;
            })
            .catch(err => console.warn('Aviso ao pré-carregar catálogo para auditoria:', err))
            .finally(() => {
                this._auditoriaCatalogPromise = null;
            });
        return this._auditoriaCatalogPromise;
    },

    _saveAuditoriaDraft() {
        try {
            sessionStorage.setItem('blocagem_auditoria_draft', JSON.stringify(this.auditoriaScannedLabels));
        } catch (e) {}
    },

    _loadAuditoriaDraft() {
        try {
            const raw = sessionStorage.getItem('blocagem_auditoria_draft');
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                this.auditoriaScannedLabels = parsed.filter(x => x && x.id && this._normalizeNoteType(x.note_type));
            }
        } catch (e) {}
    },

    _clearAuditoriaDraft() {
        try {
            sessionStorage.removeItem('blocagem_auditoria_draft');
        } catch (e) {}
    },

    _playAuditoriaBeep(kind) {
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            if (!this._audioCtx) this._audioCtx = new AudioCtx();
            if (this._audioCtx.state === 'suspended') {
                this._audioCtx.resume().catch(() => {});
            }
            const ctx = this._audioCtx;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);

            const now = ctx.currentTime;
            if (kind === 'success') {
                osc.type = 'sine';
                osc.frequency.setValueAtTime(880, now);
                gain.gain.setValueAtTime(0.12, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
                osc.start(now);
                osc.stop(now + 0.12);
            } else if (kind === 'warn') {
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(340, now);
                gain.gain.setValueAtTime(0.16, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
                osc.start(now);
                osc.stop(now + 0.23);
            } else {
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(175, now);
                gain.gain.setValueAtTime(0.16, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
                osc.start(now);
                osc.stop(now + 0.3);
            }
        } catch (e) {}
    },

    _setAuditoriaFeedback(messageHtml, level = 'neutral') {
        const el = document.getElementById('blocagemAuditoriaFeedback');
        if (!el) return;
        const colors = {
            neutral: 'var(--text-muted)',
            success: 'var(--success, #10b981)',
            warn: '#f59e0b',
            error: 'var(--error, #ef4444)'
        };
        el.style.color = colors[level] || colors.neutral;
        el.innerHTML = messageHtml;
    },

    openAuditoriaModal() {
        this._ensureModals();
        if (!this.lastData) {
            this.load().then(() => this.openAuditoriaModal());
            return;
        }

        if (this.auditoriaScannedLabels.length === 0) {
            this._loadAuditoriaDraft();
        }
        this.auditoriaTypeFilter = null;

        const searchEl = document.getElementById('blocagemAuditoriaSearch');
        if (searchEl) searchEl.value = '';

        const keepMountedEl = document.getElementById('blocagemAuditoriaKeepMounted');
        if (keepMountedEl) keepMountedEl.checked = false;

        const montadaCounts = (this.lastData && this.lastData.montada) ? this.lastData.montada : {};
        let totalMontada = 0;
        for (const cfg of Object.values(this.typeConfig)) {
            totalMontada += Number(montadaCounts[cfg.key]) || 0;
        }
        const mountedBox = document.getElementById('blocagemAuditoriaMountedBox');
        const mountedQty = document.getElementById('blocagemAuditoriaMountedQty');
        if (mountedBox && mountedQty) {
            mountedQty.textContent = String(totalMontada);
            mountedBox.style.display = totalMontada > 0 ? 'block' : 'none';
        }

        this._prefetchAuditoriaCatalog();
        this.renderAuditoriaModalState();
        this._setAuditoriaFeedback(
            this.auditoriaScannedLabels.length > 0
                ? `📋 Lista em andamento restaurada (${this.auditoriaScannedLabels.length} etiqueta(s)). Continue bipando ou clique em Limpar Lista para recomeçar.`
                : 'Pronto para leitura. Bipe as etiquetas físicas que devem permanecer na Blocagem.',
            'neutral'
        );

        document.getElementById('blocagemAuditoriaModal').classList.add('active');
        setTimeout(() => {
            const scanInput = document.getElementById('blocagemAuditoriaScanInput');
            if (scanInput) {
                scanInput.value = '';
                scanInput.focus();
            }
        }, 80);
    },

    closeAuditoriaModal() {
        if (this._auditoriaSubmitting) return;
        const modal = document.getElementById('blocagemAuditoriaModal');
        if (modal) modal.classList.remove('active');
    },

    async _resolveAuditoriaToken(rawToken) {
        const clean = String(rawToken || '').split(',')[0].trim().replace(/^#/, '');
        if (!clean) return null;

        const lower = clean.toLowerCase();
        let found = this._auditoriaCatalogByCode.get(lower) || null;
        if (!found && /^\d+$/.test(clean)) {
            found = this._auditoriaCatalogById.get(String(parseInt(clean, 10))) || null;
        }
        if (!found) {
            const prefixMatch = clean.match(/^(\d+)[uU]/);
            if (prefixMatch) {
                found = this._auditoriaCatalogById.get(String(parseInt(prefixMatch[1], 10))) || null;
            }
        }

        if (found) return found;

        // Fallback direto no backend caso o catálogo ainda esteja carregando ou a etiqueta seja recém-criada
        const res = await app.apiRequest(`/api/blocagem/lookup-label?q=${encodeURIComponent(clean)}`);
        if (res && res.ok) {
            const data = await res.json();
            if (data && data.id) {
                this._upsertAuditoriaCatalogItem(data);
                return data;
            }
        }
        return null;
    },

    async handleAuditoriaScanSubmit() {
        const input = document.getElementById('blocagemAuditoriaScanInput');
        if (!input || this._auditoriaSubmitting) return;

        const rawValue = input.value.trim();
        input.value = '';
        input.focus();
        if (!rawValue) return;

        // Suportar tanto leitura unitária (scanner) quanto colagem de múltiplos códigos separados por quebra de linha/espaço/;
        const tokens = rawValue
            .split(/[\r\n;\t ]+/)
            .map(s => s.split(',')[0].trim().replace(/^#/, ''))
            .filter(Boolean);

        if (tokens.length === 0) return;

        let addedCount = 0;
        let dupCount = 0;
        let notFoundList = [];
        let lastAdded = null;

        for (const token of tokens) {
            try {
                const resolved = await this._resolveAuditoriaToken(token);
                if (!resolved) {
                    notFoundList.push(token);
                    continue;
                }

                const normType = this._normalizeNoteType(resolved.note_type);
                const cfg = normType ? this.typeConfig[normType] : null;
                if (!cfg) {
                    notFoundList.push(token);
                    continue;
                }

                const numId = Number(resolved.id);
                if (this.auditoriaScannedLabels.some(item => Number(item.id) === numId)) {
                    dupCount++;
                    lastAdded = { duplicate: true, id: numId, code: resolved.code, label: cfg.label };
                    continue;
                }

                const entry = {
                    id: numId,
                    code: resolved.code || String(numId),
                    note_type: normType,
                    scannedAt: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                };
                this.auditoriaScannedLabels.unshift(entry);
                addedCount++;
                lastAdded = { duplicate: false, entry, cfg };
            } catch (err) {
                console.error('Erro ao consultar etiqueta na auditoria:', err);
                notFoundList.push(token);
            }
        }

        this._saveAuditoriaDraft();
        this.renderAuditoriaModalState();

        if (tokens.length === 1) {
            if (addedCount === 1 && lastAdded && !lastAdded.duplicate) {
                this._playAuditoriaBeep('success');
                const valFmt = lastAdded.cfg.unitValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
                this._setAuditoriaFeedback(
                    `✅ Lida: <strong>#${lastAdded.entry.id}</strong> (${app.escapeHtml(lastAdded.entry.code)}) — <strong>${lastAdded.cfg.label}</strong> (${valFmt})`,
                    'success'
                );
            } else if (dupCount === 1 && lastAdded && lastAdded.duplicate) {
                this._playAuditoriaBeep('warn');
                this._setAuditoriaFeedback(
                    `⚠️ Etiqueta <strong>#${lastAdded.id}</strong> (${lastAdded.label}) já foi lida nesta auditoria!`,
                    'warn'
                );
            } else {
                this._playAuditoriaBeep('error');
                this._setAuditoriaFeedback(
                    `❌ Etiqueta <strong>"${app.escapeHtml(tokens[0])}"</strong> não encontrada no sistema!`,
                    'error'
                );
            }
        } else {
            if (notFoundList.length > 0) {
                this._playAuditoriaBeep('warn');
                this._setAuditoriaFeedback(
                    `📋 Lote processado: <strong>${addedCount}</strong> adicionada(s), <strong>${dupCount}</strong> duplicada(s), <strong>${notFoundList.length}</strong> não encontrada(s) (${app.escapeHtml(notFoundList.slice(0, 5).join(', '))}).`,
                    'warn'
                );
            } else {
                this._playAuditoriaBeep('success');
                this._setAuditoriaFeedback(
                    `✅ Lote processado: <strong>${addedCount}</strong> etiqueta(s) adicionada(s)${dupCount > 0 ? ` (${dupCount} duplicada(s) ignorada(s))` : ''}.`,
                    'success'
                );
            }
        }
    },

    removeAuditoriaLabel(labelId) {
        const numId = Number(labelId);
        this.auditoriaScannedLabels = this.auditoriaScannedLabels.filter(item => Number(item.id) !== numId);
        this._saveAuditoriaDraft();
        this.renderAuditoriaModalState();
        const scanInput = document.getElementById('blocagemAuditoriaScanInput');
        if (scanInput) scanInput.focus();
    },

    clearAuditoriaList() {
        if (this.auditoriaScannedLabels.length === 0) return;
        if (!confirm(`Deseja limpar todas as ${this.auditoriaScannedLabels.length} etiqueta(s) bipadas da lista atual?`)) {
            return;
        }
        this.auditoriaScannedLabels = [];
        this.auditoriaTypeFilter = null;
        this._clearAuditoriaDraft();
        this.renderAuditoriaModalState();
        this._setAuditoriaFeedback('🧹 Lista limpa. Bipe as etiquetas físicas para iniciar nova contagem.', 'neutral');
        const scanInput = document.getElementById('blocagemAuditoriaScanInput');
        if (scanInput) scanInput.focus();
    },

    setAuditoriaTypeFilter(typeKey) {
        this.auditoriaTypeFilter = this.auditoriaTypeFilter === typeKey ? null : typeKey;
        this.renderAuditoriaModalState();
    },

    renderAuditoriaModalState() {
        const countsByType = {};
        for (const type of Object.keys(this.typeConfig)) {
            countsByType[type] = 0;
        }
        let totalValue = 0;

        for (const item of this.auditoriaScannedLabels) {
            const norm = this._normalizeNoteType(item.note_type);
            if (norm && this.typeConfig[norm]) {
                countsByType[norm]++;
                totalValue += this.typeConfig[norm].unitValue;
            }
        }

        const summaryGrid = document.getElementById('blocagemAuditoriaSummaryGrid');
        if (summaryGrid) {
            let html = '';
            for (const [type, cfg] of Object.entries(this.typeConfig)) {
                const count = countsByType[type] || 0;
                const isSelected = this.auditoriaTypeFilter === type;
                const titleColor = cfg.textColor || cfg.color;
                html += `
                    <div onclick="blocagem.setAuditoriaTypeFilter('${type}')" title="Clique para filtrar ${cfg.label}"
                        style="cursor: pointer; user-select: none; background: ${isSelected ? 'rgba(99, 102, 241, 0.16)' : 'var(--bg-tertiary, #171717)'}; border: 1px solid ${isSelected ? cfg.color : 'var(--border-color, #262626)'}; border-left: 3px solid ${cfg.color}; border-radius: 8px; padding: 0.5rem 0.65rem;">
                        <div style="font-size: 0.7rem; font-weight: 700; color: ${titleColor}; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${cfg.label}</div>
                        <div style="font-size: 1.35rem; font-weight: 700; color: var(--text-primary); line-height: 1.15; margin-top: 0.1rem;">${count}</div>
                    </div>
                `;
            }

            const totalValFmt = totalValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
            html += `
                <div onclick="blocagem.setAuditoriaTypeFilter(null)" title="Mostrar todas"
                    style="cursor: pointer; user-select: none; background: linear-gradient(135deg, var(--primary, #6366f1), #7c3aed); border-radius: 8px; padding: 0.5rem 0.65rem; color: #fff;">
                    <div style="font-size: 0.7rem; font-weight: 700; text-transform: uppercase; opacity: 0.92;">Total Lido</div>
                    <div style="font-size: 1.35rem; font-weight: 700; line-height: 1.15; margin-top: 0.1rem;">${this.auditoriaScannedLabels.length}</div>
                    <div style="font-size: 0.7rem; opacity: 0.9; margin-top: 0.05rem;">${totalValFmt}</div>
                </div>
            `;
            summaryGrid.innerHTML = html;
        }

        const countEl = document.getElementById('blocagemAuditoriaCount');
        if (countEl) countEl.textContent = String(this.auditoriaScannedLabels.length);

        const badgeEl = document.getElementById('blocagemAuditoriaActiveFilterBadge');
        if (badgeEl) {
            if (this.auditoriaTypeFilter && this.typeConfig[this.auditoriaTypeFilter]) {
                badgeEl.style.display = 'inline-block';
                badgeEl.textContent = `Filtro: ${this.typeConfig[this.auditoriaTypeFilter].label} ✕`;
            } else {
                badgeEl.style.display = 'none';
            }
        }

        this.renderAuditoriaList();
    },

    renderAuditoriaList() {
        const tbody = document.getElementById('blocagemAuditoriaTableBody');
        if (!tbody) return;

        const searchEl = document.getElementById('blocagemAuditoriaSearch');
        const q = searchEl ? searchEl.value.trim().toLowerCase() : '';

        const filtered = this.auditoriaScannedLabels.filter(item => {
            if (this.auditoriaTypeFilter && item.note_type !== this.auditoriaTypeFilter) return false;
            if (!q) return true;
            const cfg = this.typeConfig[item.note_type];
            const labelName = cfg ? cfg.label.toLowerCase() : '';
            return String(item.id).includes(q)
                || String(item.code || '').toLowerCase().includes(q)
                || labelName.includes(q);
        });

        if (filtered.length === 0) {
            const emptyMsg = this.auditoriaScannedLabels.length === 0
                ? 'Nenhuma etiqueta lida ainda — a Blocagem iniciará zerada (0) e somará apenas o que você bipar.'
                : 'Nenhuma etiqueta lida corresponde ao filtro atual.';
            tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 1.25rem;">${emptyMsg}</td></tr>`;
            return;
        }

        const totalLen = filtered.length;
        let html = '';
        filtered.forEach((item, idx) => {
            const cfg = this.typeConfig[item.note_type] || { label: item.note_type, color: '#888', unitValue: 0 };
            const titleColor = cfg.textColor || cfg.color;
            const valFmt = cfg.unitValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
            html += `
                <tr>
                    <td style="padding: 0.4rem 0.6rem; text-align: center; color: var(--text-muted); font-size: 0.78rem;">${totalLen - idx}</td>
                    <td style="padding: 0.4rem 0.6rem; font-family: monospace; font-weight: 700;">
                        #${item.id} <span style="color: var(--text-muted); font-weight: 400; font-size: 0.8rem;">(${app.escapeHtml(item.code)})</span>
                    </td>
                    <td style="padding: 0.4rem 0.6rem;">
                        <span style="display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: ${cfg.color}; margin-right: 0.4rem;"></span>
                        <strong style="color: ${titleColor};">${cfg.label}</strong>
                    </td>
                    <td style="padding: 0.4rem 0.6rem; text-align: right; font-weight: 600;">${valFmt}</td>
                    <td style="padding: 0.4rem 0.6rem; text-align: center;">
                        <button type="button" class="btn btn-secondary no-cooldown" style="padding: 0.15rem 0.55rem; font-size: 0.75rem; color: var(--error, #ef4444);" onclick="blocagem.removeAuditoriaLabel(${item.id})">Remover</button>
                    </td>
                </tr>
            `;
        });
        tbody.innerHTML = html;
    },

    async submitAuditoria() {
        if (this._auditoriaSubmitting) return;

        // Se houver algum código digitado no input sem Enter, processar primeiro
        const pendingInput = document.getElementById('blocagemAuditoriaScanInput');
        if (pendingInput && pendingInput.value.trim()) {
            await this.handleAuditoriaScanSubmit();
        }

        const scannedCount = this.auditoriaScannedLabels.length;
        const keepMountedEl = document.getElementById('blocagemAuditoriaKeepMounted');
        const keepMounted = Boolean(keepMountedEl && keepMountedEl.checked);
        const notesEl = document.getElementById('blocagemAuditoriaNotes');
        const notes = notesEl ? notesEl.value.trim() : '';

        let confirmMsg = '';
        if (scannedCount === 0 && !keepMounted) {
            confirmMsg = 'ATENÇÃO: Nenhuma etiqueta foi lida!\n\n' +
                'Ao confirmar, o módulo de Blocagem será totalmente ZERADO (0 etiquetas) e TODAS as etiquetas do sistema terão o status alterado para CONSUMIDAS.\n\n' +
                'Deseja realmente zerar toda a Blocagem?';
        } else {
            confirmMsg = `Confirmar Auditoria da Blocagem?\n\n` +
                `• Etiquetas lidas que serão contabilizadas no Cofre: ${scannedCount}\n` +
                (keepMounted ? `• Etiquetas Em Montagem na rua: serão preservadas\n` : `• Etiquetas Em Montagem não lidas: também virarão CONSUMIDAS (Blocagem 100% zerada antes da leitura)\n`) +
                `• Todas as demais etiquetas não lidas terão o status alterado para CONSUMIDAS.\n\n` +
                `Deseja finalizar a auditoria agora?`;
        }

        if (!confirm(confirmMsg)) return;

        const submitBtn = document.getElementById('btnSubmitAuditoria');
        const originalBtnText = submitBtn ? submitBtn.innerHTML : '✅ Finalizar Auditoria';
        this._auditoriaSubmitting = true;
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.innerHTML = '⏳ Processando Auditoria...';
        }

        try {
            const labelIds = this.auditoriaScannedLabels.map(item => Number(item.id));
            const response = await app.apiRequest('/api/blocagem/auditoria', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    label_ids: labelIds,
                    keep_mounted: keepMounted,
                    notes: notes || 'AUDITORIA POR LEITURA DE ETIQUETAS'
                })
            });

            const result = await response.json().catch(() => ({}));
            if (!response.ok) {
                alert('Erro ao realizar auditoria: ' + (result.error || 'Erro desconhecido'));
                return;
            }

            this.auditoriaScannedLabels = [];
            this.auditoriaTypeFilter = null;
            this._clearAuditoriaDraft();
            this._auditoriaCatalogById.clear();
            this._auditoriaCatalogByCode.clear();

            if (app.invalidateCacheFor) {
                app.invalidateCacheFor('/api/blocagem');
                app.invalidateCacheFor('/api/labels');
            }
            if (typeof montagem !== 'undefined') montagem.labelsCache = null;
            if (typeof desmontagem !== 'undefined') desmontagem.labelsCache = null;

            this._auditoriaSubmitting = false;
            this.closeAuditoriaModal();
            if (notesEl) notesEl.value = '';

            await this.load();

            const msg = `Auditoria concluída! ${result.auditedCount || 0} etiqueta(s) contabilizada(s) na Blocagem e ${result.consumedCount || 0} etiqueta(s) não lida(s) alterada(s) para consumidas.`;
            if (typeof utils !== 'undefined' && utils.showToast) {
                utils.showToast(msg, 'success');
            } else {
                alert(msg);
            }
        } catch (error) {
            console.error('Erro ao finalizar auditoria:', error);
            alert('Falha ao finalizar auditoria: ' + (error.message || 'Erro desconhecido'));
        } finally {
            this._auditoriaSubmitting = false;
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.innerHTML = originalBtnText;
            }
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
