// Componente de Desmontagem - Fluxo: Iniciar → Nome do Evento → Scanner QR + Nova Etiqueta
const desmontagem = {
    eventName: '',
    totalValue: 0,
    scannedLabels: [],
    isScanning: false,
    loadedAssemblies: [],

    fluxoData: null,
    historyData: [],
    statusFilter: null, // 'desmontados', 'aguardando', 'parcial', or null
    looseChangeEntries: [],
    initialized: false,

    init() {
        if (!this.initialized) {
            this.initialized = true;
            this.applyPresetFilter();
        } else {
            this.loadHistory();
        }
    },

    applyPresetFilter() {
        const preset = document.getElementById('desmontagemFilterPreset');
        const startDateEl = document.getElementById('desmontagemFilterStartDate');
        const endDateEl = document.getElementById('desmontagemFilterEndDate');
        if (!preset || !startDateEl || !endDateEl) return;

        const presetVal = preset.value;
        const today = new Date();
        const year = today.getFullYear();
        const month = String(today.getMonth() + 1).padStart(2, '0');
        
        if (presetVal === 'todos') {
            startDateEl.value = '';
            endDateEl.value = '';
        } else if (presetVal === 'mes') {
            startDateEl.value = `${year}-${month}-01`;
            endDateEl.value = `${year}-${month}-${new Date(year, today.getMonth() + 1, 0).getDate()}`;
        } else if (presetVal === 'semana_atual') {
            const dayOfWeek = today.getDay();
            const jsDay = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
            const firstDayOfWeek = new Date(today);
            firstDayOfWeek.setDate(today.getDate() - jsDay);
            const lastDayOfWeek = new Date(firstDayOfWeek);
            lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 6);
            
            startDateEl.value = `${firstDayOfWeek.getFullYear()}-${String(firstDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(firstDayOfWeek.getDate()).padStart(2, '0')}`;
            endDateEl.value = `${lastDayOfWeek.getFullYear()}-${String(lastDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(lastDayOfWeek.getDate()).padStart(2, '0')}`;
        } else if (presetVal === 'semana_passada') {
            const dayOfWeek = today.getDay();
            const jsDay = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
            const firstDayOfWeek = new Date(today);
            firstDayOfWeek.setDate(today.getDate() - jsDay - 7);
            const lastDayOfWeek = new Date(firstDayOfWeek);
            lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 6);
            
            startDateEl.value = `${firstDayOfWeek.getFullYear()}-${String(firstDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(firstDayOfWeek.getDate()).padStart(2, '0')}`;
            endDateEl.value = `${lastDayOfWeek.getFullYear()}-${String(lastDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(lastDayOfWeek.getDate()).padStart(2, '0')}`;
        } else if (presetVal === 'semana') {
            const dayOfWeek = today.getDay();
            const diffToWed = (dayOfWeek + 7 - 3) % 7;
            const firstDayOfWeek = new Date(today);
            firstDayOfWeek.setDate(today.getDate() - diffToWed);
            const lastDayOfWeek = new Date(firstDayOfWeek);
            lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 6);
            
            startDateEl.value = `${firstDayOfWeek.getFullYear()}-${String(firstDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(firstDayOfWeek.getDate()).padStart(2, '0')}`;
            endDateEl.value = `${lastDayOfWeek.getFullYear()}-${String(lastDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(lastDayOfWeek.getDate()).padStart(2, '0')}`;
        }
        
        this.loadHistory();
    },

    async loadHistory() {
        try {
            const params = new URLSearchParams();
            const startDate = document.getElementById('desmontagemFilterStartDate');
            const endDate = document.getElementById('desmontagemFilterEndDate');
            const dateType = document.getElementById('desmontagemFilterDateType');
            
            if (startDate && startDate.value) params.append('start_date', startDate.value);
            if (endDate && endDate.value) params.append('end_date', endDate.value);
            if (dateType && dateType.value) params.append('date_type', dateType.value);
            
            // Buscar o fluxo financeiro (montagens + desmontagens) para o período
            const fluxoResponse = await app.apiRequest('/api/fluxo?' + params.toString());
            
            if (fluxoResponse.ok) {
                const fluxoData = await fluxoResponse.json();
                
                // Transformar os dados do fluxo em itens para a tabela de histórico
                // Cada evento do fluxo que tenha montagem > 0 é um "troco" que deve aparecer
                this.historyData = fluxoData
                    .filter(e => e.total_montado > 0)
                    .map(e => {
                        const montado = parseFloat(e.total_montado) || 0;
                        const desmontado = parseFloat(e.total_desmontado) || 0;
                        let status, statusIcon, statusColor;
                        
                        if (desmontado >= montado && montado > 0) {
                            status = 'finalizado';
                            statusIcon = '✅';
                            statusColor = 'var(--success-color)';
                        } else if (desmontado > 0) {
                            status = 'parcial';
                            statusIcon = '⚠️';
                            statusColor = 'var(--warning-color)';
                        } else {
                            status = 'aguardando';
                            statusIcon = '⏳';
                            statusColor = 'var(--warning-color)';
                        }
                        
                        return {
                            event_name: e.event_name,
                            total_montado: montado,
                            total_desmontado: desmontado,
                            last_updated: e.last_updated,
                            status: status,
                            statusIcon: statusIcon,
                            statusColor: statusColor,
                            observacao: e.observacao || ''
                        };
                    });
                
                this.renderHistory();
            }
        } catch (error) {
            console.error('Erro ao buscar histórico de desmontagens:', error);
        }
    },

    renderHistory() {
        const tbody = document.getElementById('desmontagemHistoryTableBody');
        if (!tbody) return;

        // Filter by event name
        const filterEventEl = document.getElementById('desmontagemFilterEvent');
        const filterText = filterEventEl ? filterEventEl.value.trim().toLowerCase() : '';

        // Populate datalist for autocomplete
        const datalist = document.getElementById('desmontagemFilterEventList');
        if (datalist && this.historyData) {
            const events = [...new Set(this.historyData.map(d => d.event_name).filter(Boolean))];
            datalist.innerHTML = events.map(e => `<option value="${e}">`).join('');
        }

        let data = this.historyData || [];
        if (filterText) {
            data = data.filter(d => d.event_name && d.event_name.toLowerCase().includes(filterText));
        }

        // Count statuses for badges
        let desmontadosCount = 0;
        let aguardandoCount = 0;
        let parcialCount = 0;

        (this.historyData || []).forEach(d => {
            if (d.status === 'finalizado') {
                desmontadosCount++;
            } else if (d.status === 'aguardando') {
                aguardandoCount++;
            } else if (d.status === 'parcial') {
                parcialCount++;
            }
        });

        const desmontadosEl = document.getElementById('desmontagemDesmontadosCount');
        const aguardandoEl = document.getElementById('desmontagemAguardandoCount');
        const parcialEl = document.getElementById('desmontagemParcialCount');
        if (desmontadosEl) desmontadosEl.textContent = desmontadosCount;
        if (aguardandoEl) aguardandoEl.textContent = aguardandoCount;
        if (parcialEl) parcialEl.textContent = parcialCount;

        // Apply status filter
        if (this.statusFilter === 'desmontados') {
            data = data.filter(d => d.status === 'finalizado');
        } else if (this.statusFilter === 'aguardando') {
            data = data.filter(d => d.status === 'aguardando');
        } else if (this.statusFilter === 'parcial') {
            data = data.filter(d => d.status === 'parcial');
        }

        // Update filter button styles
        ['filterDesmontadosBtn', 'filterAguardandoBtn', 'filterParcialBtn'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.style.borderColor = 'var(--border-color)';
        });
        if (this.statusFilter === 'desmontados') {
            const el = document.getElementById('filterDesmontadosBtn');
            if (el) el.style.borderColor = 'var(--success-color)';
        } else if (this.statusFilter === 'aguardando') {
            const el = document.getElementById('filterAguardandoBtn');
            if (el) el.style.borderColor = 'var(--warning-color)';
        } else if (this.statusFilter === 'parcial') {
            const el = document.getElementById('filterParcialBtn');
            if (el) el.style.borderColor = 'var(--error-color)';
        }

        if (data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Nenhum troco encontrado no período.</td></tr>';
            return;
        }

        let html = '';
        data.forEach(d => {
            const statusLabel = d.status === 'finalizado' ? 'Finalizado' 
                              : d.status === 'parcial' ? 'Parcial' 
                              : 'Aguardando';
            
            const saldo = d.total_montado - d.total_desmontado;
            const saldoText = saldo > 0 ? `Falta: ${dashboard.formatCurrency(saldo)}` : '';

            html += `
                <tr>
                    <td>${d.last_updated ? utils.formatDateTime(d.last_updated) : '-'}</td>
                    <td><strong>${d.event_name || '-'}</strong></td>
                    <td>
                        <div style="font-size: 0.85rem;">
                            <span style="color: var(--primary);">Montado: ${dashboard.formatCurrency(d.total_montado)}</span>
                        </div>
                    </td>
                    <td>
                        <div style="font-size: 0.85rem;">
                            <span style="color: var(--success-color);">Desmontado: ${dashboard.formatCurrency(d.total_desmontado)}</span>
                        </div>
                    </td>
                    <td style="font-weight: bold; color: ${saldo > 0 ? 'var(--error-color)' : 'var(--success-color)'};">
                        ${saldo > 0 ? '-' + dashboard.formatCurrency(saldo) : dashboard.formatCurrency(0)}
                    </td>
                    <td><span style="color: ${d.statusColor};">${d.statusIcon} ${statusLabel}</span></td>
                    <td style="text-align: center; white-space: nowrap;">
                        ${d.status !== 'finalizado' ? `<button class="btn btn-primary" style="padding: 0.3rem 0.6rem; font-size: 0.8rem;" onclick="desmontagem.startFromHistory('${(d.event_name || '').replace(/'/g, "\\'")}')" title="Iniciar desmontagem deste evento">▶</button>` : ''}
                    </td>
                </tr>
            `;
        });
        tbody.innerHTML = html;
    },

    toggleStatusFilter(status) {
        if (this.statusFilter === status) {
            this.statusFilter = null;
        } else {
            this.statusFilter = status;
        }
        this.renderHistory();
    },

    async startFromHistory(eventName) {
        // Iniciar desmontagem diretamente a partir do histórico
        this.eventName = eventName;
        this.totalValue = 0;
        this.scannedLabels = [];
        this.looseChangeEntries = [];

        document.getElementById('btnStartDesmontagem').classList.add('hidden');
        document.getElementById('desmontagemContent').classList.remove('hidden');
        document.getElementById('desmontagemEventName').textContent = this.eventName;

        this.updateTable();
        this.loadAssembliesAndInitScanner();
    },

    async deleteDisassembly(id) {
        if (!confirm('Deseja realmente excluir esta desmontagem?')) return;
        try {
            const response = await app.apiRequest(`/api/disassemblies/${id}`, { method: 'DELETE' });
            if (response.ok) {
                this.loadHistory();
            } else {
                alert('Erro ao excluir desmontagem.');
            }
        } catch (error) {
            console.error('Erro:', error);
            alert('Falha ao tentar excluir.');
        }
    },

    addLooseChange() {
        const input = document.getElementById('desmontagemTrocoAvulsoInput');
        if (!input) return;
        const val = parseFloat(input.value);
        if (!val || val <= 0) { alert('Informe um valor válido.'); return; }
        this.looseChangeEntries.push(val);
        input.value = '';
        this.renderLooseChangeList();
        this.updateTotals();
        const scanInput = document.getElementById('desmontagemScannerInput');
        if (scanInput) scanInput.focus();
    },

    renderLooseChangeList() {
        const container = document.getElementById('desmontagemLooseChangeList');
        if (!container) return;
        if (this.looseChangeEntries.length === 0) {
            container.innerHTML = '';
            return;
        }
        let html = '';
        let total = 0;
        this.looseChangeEntries.forEach((val, idx) => {
            total += val;
            html += `<div style="display:flex; justify-content:space-between; align-items:center; padding:0.2rem 0.4rem; margin-top:0.2rem; background:var(--bg-card); border-radius:4px; border:1px solid var(--border-color); font-size:0.85rem;">
                <span>${dashboard.formatCurrency(val)}</span>
                <button class="btn btn-error" style="padding:0.1rem 0.3rem; font-size:0.7rem;" onclick="desmontagem.removeLooseChange(${idx})">✕</button>
            </div>`;
        });
        container.innerHTML = html;
    },

    removeLooseChange(idx) {
        this.looseChangeEntries.splice(idx, 1);
        this.renderLooseChangeList();
        this.updateTotals();
    },

    getLooseChangeTotal() {
        return this.looseChangeEntries.reduce((s, v) => s + v, 0);
    },

    updateTotals() {
        const etiquetasTotal = this.scannedLabels.reduce((sum, l) => sum + dashboard.getLabelValue(l.note_type), 0);
        const avulsoTotal = this.getLooseChangeTotal();
        const total = etiquetasTotal + avulsoTotal;

        const avulsoEl = document.getElementById('desmontagemTrocoAvulsoTotal');
        const etiquetasEl = document.getElementById('desmontagemEtiquetasTotal');
        const totalEl = document.getElementById('desmontagemTotalValue');
        
        if (avulsoEl) avulsoEl.textContent = dashboard.formatCurrency(avulsoTotal);
        if (etiquetasEl) etiquetasEl.textContent = dashboard.formatCurrency(etiquetasTotal);
        if (totalEl) totalEl.textContent = dashboard.formatCurrency(total);

        this.totalValue = total;
    },

    async start() {
        const select = document.getElementById('desmontagemEventSelect');
        if (select) {
            select.innerHTML = '<option value="" disabled selected>Carregando eventos...</option>';
        }
        document.getElementById('desmontagemEventError').classList.add('hidden');
        
        try {
            const response = await app.apiRequest('/api/fluxo');
            if (response.ok) {
                this.fluxoData = await response.json();
                this.populateSelect();
            }
        } catch (e) {
            console.error('Erro ao carregar dados do fluxo:', e);
            if (select) select.innerHTML = '<option value="" disabled selected>Erro ao carregar eventos</option>';
        }

        document.getElementById('desmontagemEventModal').classList.add('active');
        // Resetar o checkbox ao abrir
        const check = document.getElementById('desmontagemShowFinalized');
        if (check) check.checked = false;
        
        setTimeout(() => { if(select) select.focus(); }, 100);
    },

    populateSelect() {
        const select = document.getElementById('desmontagemEventSelect');
        const showFinalized = document.getElementById('desmontagemShowFinalized') ? document.getElementById('desmontagemShowFinalized').checked : false;
        
        if (!select || !this.fluxoData) return;

        // Filtra eventos montados
        let montados = this.fluxoData.filter(e => e.event_name && e.total_montado > 0);
        
        select.innerHTML = '<option value="" disabled selected>Selecione um evento...</option>';
        
        if (montados.length === 0) {
            select.innerHTML = '<option value="" disabled selected>Nenhum evento montado disponível</option>';
            return;
        }

        let hasOptions = false;

        montados.forEach(e => {
            const montado = parseFloat(e.total_montado) || 0;
            const desmontado = parseFloat(e.total_desmontado) || 0;
            const isFinalized = desmontado >= montado;
            const isPartial = desmontado > 0 && desmontado < montado;

            // Se for finalizado e a caixa não estiver marcada, ignora
            if (isFinalized && !showFinalized) return;

            const option = document.createElement('option');
            option.value = e.event_name;
            
            if (isFinalized) {
                option.textContent = `${e.event_name} (✅ Finalizado)`;
            } else if (isPartial) {
                option.textContent = `${e.event_name} (⚠️ Parcial: -R$ ${desmontado.toFixed(2)})`;
            } else {
                option.textContent = e.event_name;
            }
            
            select.appendChild(option);
            hasOptions = true;
        });

        if (!hasOptions) {
            select.innerHTML = '<option value="" disabled selected>Nenhum evento pendente disponível</option>';
        }
    },

    closeModal() {
        document.getElementById('desmontagemEventModal').classList.remove('active');
    },

    confirmStart() {
        const select = document.getElementById('desmontagemEventSelect');
        const input = select ? select.value : '';
        const err = document.getElementById('desmontagemEventError');
        
        if (!input) {
            err.textContent = 'Selecione um evento para iniciar a desmontagem.';
            err.classList.remove('hidden');
            return;
        }

        if (this.fluxoData) {
            const inputLower = input.toLowerCase();
            const eventInfo = this.fluxoData.find(e => e.event_name && e.event_name.trim().toLowerCase() === inputLower);

            if (!eventInfo) {
                err.textContent = 'Este evento não existe na guia de Montagem. Inicie uma desmontagem de um evento válido.';
                err.classList.remove('hidden');
                return;
            }
        }

        this.eventName = input;
        this.totalValue = 0;
        this.scannedLabels = [];
        this.closeModal();

        document.getElementById('btnStartDesmontagem').classList.add('hidden');
        document.getElementById('desmontagemContent').classList.remove('hidden');
        document.getElementById('desmontagemEventName').textContent = this.eventName;

        this.updateTable();
        this.loadAssembliesAndInitScanner();
    },

    async loadAssembliesAndInitScanner() {
        try {
            // Carregar montagens prévias para validar as etiquetas
            const response = await app.apiRequest('/api/assemblies');
            if (response.ok) {
                this.loadedAssemblies = await response.json();
            } else {
                this.loadedAssemblies = [];
                console.warn('Não foi possível carregar as montagens prévias.');
            }
        } catch (error) {
            console.error('Erro ao buscar assemblies:', error);
            this.loadedAssemblies = [];
        }

        try {
            // Carregar desmontagens anteriores do mesmo evento (Opção A: Visualizar o que já foi desmontado)
            const disRes = await app.apiRequest(`/api/disassemblies?event_name=${encodeURIComponent(this.eventName)}`);
            if (disRes.ok) {
                const disassemblies = await disRes.json();
                disassemblies.forEach(d => {
                    if (d.scanned_labels) {
                        try {
                            const arr = JSON.parse(d.scanned_labels);
                            arr.forEach(lbl => {
                                const actualId = typeof lbl === 'object' ? lbl.id : lbl;
                                let foundCode = '-';
                                let foundNoteType = 'Desconhecido';
                                
                                // Buscar dados completos da montagem para enriquecer a etiqueta exibida
                                if (this.loadedAssemblies) {
                                    for(const asm of this.loadedAssemblies) {
                                        if(asm.scanned_labels_data) {
                                            const enriched = asm.scanned_labels_data.find(x => String(x.id) === String(actualId));
                                            if(enriched) {
                                                foundCode = enriched.code;
                                                foundNoteType = enriched.note_type;
                                                break;
                                            }
                                        }
                                    }
                                }
                                
                                // Adiciona flag isLoaded para não enviar de novo ao salvar e impedir exclusão visual
                                const loadedLabel = { 
                                    id: actualId, 
                                    code: foundCode,
                                    note_type: foundNoteType,
                                    isLoaded: true 
                                };
                                this.scannedLabels.push(loadedLabel);
                            });
                        } catch (e) {
                            console.error('Erro ao parsear scanned_labels anteriores', e);
                        }
                    }
                });
                
                // Recalcular total da tela
                this.totalValue = this.scannedLabels.reduce((sum, l) => {
                    return sum + dashboard.getLabelValue(l.note_type);
                }, 0);
                this.updateTable();
            }
        } catch (error) {
            console.error('Erro ao buscar disassemblies anteriores:', error);
        }
        
        this.initScanner();
    },

    stop() {
        if (!confirm('Deseja realmente parar a desmontagem?')) return;
        
        this.isScanning = false;
        
        const input = document.getElementById('desmontagemScannerInput');
        if (input) {
            input.value = '';
            input.onkeyup = null;
        }

        document.getElementById('btnStartDesmontagem').classList.remove('hidden');
        document.getElementById('desmontagemContent').classList.add('hidden');

        // Recarregar a tabela de labels pois podem ter sido criadas novas
        dashboard.loadLabels();
    },

    initScanner() {
        this.isScanning = true;
        const input = document.getElementById('desmontagemScannerInput');
        if (input) {
            input.value = '';
            input.focus();
            
            document.querySelector('#desmontagemContent .scanner-container').onclick = () => input.focus();

            input.onkeyup = (e) => {
                if (e.key === 'Enter') {
                    const text = input.value.trim();
                    if (text) {
                        this.onScanSuccess(text);
                    }
                    input.value = '';
                }
            };
        }
    },

    async onScanSuccess(decodedText) {
        if (!this.isScanning) return;

        // Evitar duplicados
        if (this.scannedLabels.some(l => l.code === decodedText || String(l.id) === decodedText)) {
            return;
        }

        try {
            const response = await app.apiRequest(`/api/labels?search=${encodeURIComponent(decodedText)}`);
            
            if (response.ok) {
                const labels = await response.json();
                
                const searchCode = decodedText.trim().toLowerCase();
                const matchedLabel = labels.find(l => 
                    (l.code && String(l.code).toLowerCase() === searchCode) || 
                    String(l.id) === searchCode
                );

                if (matchedLabel) {
                    if (this.scannedLabels.some(l => l.id === matchedLabel.id)) {
                        alert(`A etiqueta #${matchedLabel.id} já foi adicionada nesta desmontagem!`);
                        return;
                    } 
                    
                    // Validar se foi montada
                    let foiMontada = false;
                    for (const assembly of this.loadedAssemblies) {
                        try {
                            const labels = JSON.parse(assembly.scanned_labels || '[]');
                            // Compatibilidade: pode ser array de inteiros [1, 2] ou array de objetos [{id: 1, box: 1}]
                            if (labels.some(l => (typeof l === 'object' ? l.id === matchedLabel.id : l === matchedLabel.id))) {
                                foiMontada = true;
                                break;
                            }
                        } catch(e) {}
                    }

                    if (!foiMontada && matchedLabel.source !== 'desmontagem') {
                        alert(`A etiqueta #${matchedLabel.id} não pôde ser desmontada pois não foi registrada em nenhuma Montagem no sistema!`);
                        return;
                    }

                    this.playBeep();
                    this.scannedLabels.unshift(matchedLabel);
                    const valor = dashboard.getLabelValue(matchedLabel.note_type);
                    this.totalValue += valor;
                    this.updateTable();
                } else {
                    alert('Etiqueta não encontrada na base de dados.');
                }
            } else {
                console.error('Erro na requisição da etiqueta');
            }
        } catch (error) {
            console.error('Erro ao processar leitura:', error);
        }
    },

    playBeep() {
        try {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (!AudioContext) return;
            const ctx = new AudioContext();
            const osc = ctx.createOscillator();
            const gainNode = ctx.createGain();
            
            osc.type = 'sine';
            osc.frequency.setValueAtTime(800, ctx.currentTime);
            
            gainNode.gain.setValueAtTime(0.1, ctx.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
            
            osc.connect(gainNode);
            gainNode.connect(ctx.destination);
            
            osc.start();
            osc.stop(ctx.currentTime + 0.1);
        } catch (e) {
            // fallback silencioso
        }
    },

    removeLabel(id) {
        const index = this.scannedLabels.findIndex(l => l.id === id);
        if (index > -1) {
            const label = this.scannedLabels[index];
            if (label.isLoaded) {
                alert('Esta etiqueta já foi salva anteriormente e não pode ser removida por aqui.');
                return;
            }
            this.totalValue -= dashboard.getLabelValue(label.note_type);
            this.scannedLabels.splice(index, 1);
            this.updateTable();
        }
    },

    updateTable() {
        document.getElementById('desmontagemCount').textContent = this.scannedLabels.length;
        document.getElementById('desmontagemTotalValue').textContent = dashboard.formatCurrency(this.totalValue);

        const tbody = document.getElementById('desmontagemTableBody');
        
        if (this.scannedLabels.length === 0) {
            tbody.innerHTML = `<tr><td colspan="4" class="text-center text-muted">Nenhuma etiqueta lida ainda. Aguardando leitura...</td></tr>`;
            return;
        }

        let html = '';
        this.scannedLabels.forEach(label => {
            const valor = dashboard.getLabelValue(label.note_type);
            const lockIcon = label.isLoaded ? ' <span title="Já salva anteriormente">🔒</span>' : '';
            const btnHtml = label.isLoaded 
                ? '<button class="btn btn-secondary" style="padding: 0.3rem 0.6rem; font-size: 0.8rem; opacity: 0.5; cursor: not-allowed;" title="Não pode remover etiqueta já salva" disabled>❌</button>'
                : `<button class="btn btn-error" style="padding: 0.3rem 0.6rem; font-size: 0.8rem;" onclick="desmontagem.removeLabel(${label.id})" title="Remover da lista">❌</button>`;
                
            html += `
                <tr style="animation: highlight 1s ease-out; ${label.isLoaded ? 'opacity: 0.8; background: var(--bg-surface);' : ''}">
                    <td>
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <div><strong>#${label.id}</strong>${lockIcon}</div>
                            <div style="text-align: right;"><small class="text-muted" style="display: flex; align-items: center;">${label.code || '-'} ${label.code ? `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="cursor: pointer; margin-left: 4px; color: var(--primary-color);" onclick="app.copyToClipboard('${label.code}')" title="Copiar código"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>` : ''}</small></div>
                        </div>
                    </td>
                    <td><strong>${label.note_type}</strong></td>
                    <td>${dashboard.formatCurrency(valor)}</td>
                    <td style="text-align: center;">
                        ${btnHtml}
                    </td>
                </tr>
            `;
        });

        tbody.innerHTML = html;
    },

    // Abre o modal de criação de etiqueta com evento pré-preenchido
    novaEtiqueta() {
        // Pré-preencher o evento no labelEditor
        labelEditor.lastEventName = this.eventName;
        labelEditor.openModal(null, 'desmontagem');

        // Após abrir, forçar o checkbox e campo de evento
        setTimeout(() => {
            const checkbox = document.getElementById('isFirstDesmontagem');
            if (checkbox) {
                checkbox.checked = true;
                labelEditor.toggleEventName(true);
                document.getElementById('eventName').value = this.eventName;
            }
        }, 100);
    },

    async save() {
        const newLabels = this.scannedLabels.filter(l => !l.isLoaded);
        
        if (newLabels.length === 0) {
            alert('Não há NOVAS etiquetas para salvar nesta desmontagem.');
            return;
        }

        if (!confirm(`Salvar ${newLabels.length} novas etiquetas para a desmontagem "${this.eventName}"?`)) return;

        try {
            const newTotalValue = newLabels.reduce((sum, l) => {
                return sum + dashboard.getLabelValue(l.note_type);
            }, 0);

            const payload = {
                event_name: this.eventName,
                total_value: newTotalValue,
                scanned_labels: newLabels.map(l => l.id)
            };

            const response = await app.apiRequest('/api/disassemblies', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (response.ok) {
                alert('Novas etiquetas de desmontagem salvas com sucesso!');
                this.stop(); // Finaliza e limpa a tela
            } else {
                const data = await response.json();
                alert('Erro ao salvar desmontagem: ' + data.error);
            }
        } catch (error) {
            console.error('Erro ao salvar desmontagem:', error);
            alert('Falha ao tentar salvar a desmontagem.');
        }
    }
};
