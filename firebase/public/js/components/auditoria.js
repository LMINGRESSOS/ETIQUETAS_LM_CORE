// Componente de Auditoria do Cofre — Bipagem com Voz (pt-BR), Valores Sem Etiqueta, Apuração de Divergências e Histórico de Relatórios
const auditoria = {
    TYPE_CONFIG: {
        '2':             { type: '2',             key: 'tipo_2',             label: 'Tipo 2',        spoken: 'Tipo 2',        color: '#3498db', textColor: '#3498db', unitValue: 200 },
        '5':             { type: '5',             key: 'tipo_5',             label: 'Tipo 5',        spoken: 'Tipo 5',        color: '#9b59b6', textColor: '#9b59b6', unitValue: 300 },
        '10':            { type: '10',            key: 'tipo_10',            label: 'Tipo 10',       spoken: 'Tipo 10',       color: '#722f37', textColor: '#c0545e', unitValue: 300 },
        'bloco':         { type: 'bloco',         key: 'tipo_bloco',         label: 'Bloco',         spoken: 'Bloco',         color: '#e67e22', textColor: '#e67e22', unitValue: 250 },
        'moedas':        { type: 'moedas',        key: 'tipo_moedas',        label: 'Moedas',        spoken: 'Moedas',        color: '#f1c40f', textColor: '#f1c40f', unitValue: 50  },
        'moedas_miudas': { type: 'moedas_miudas', key: 'tipo_moedas_miudas', label: 'Moedas Miúdas', spoken: 'Moedas Miúdas', color: '#2ecc71', textColor: '#2ecc71', unitValue: 10  }
    },

    ORDERED_TYPES: ['2', '5', '10', 'bloco', 'moedas', 'moedas_miudas'],

    UNLABELED_CATALOG: [
        // Pacotes / Blocos sem etiqueta
        { key: 'pacote_2',             group: 'Pacotes / Blocos (Sem Etiqueta)', category: 'pacote', note_type: '2',             label: 'Tipo 2 (Pacote s/ Etiqueta)',        unitValue: 200   },
        { key: 'pacote_5',             group: 'Pacotes / Blocos (Sem Etiqueta)', category: 'pacote', note_type: '5',             label: 'Tipo 5 (Pacote s/ Etiqueta)',        unitValue: 300   },
        { key: 'pacote_10',            group: 'Pacotes / Blocos (Sem Etiqueta)', category: 'pacote', note_type: '10',            label: 'Tipo 10 (Pacote s/ Etiqueta)',       unitValue: 300   },
        { key: 'pacote_bloco',         group: 'Pacotes / Blocos (Sem Etiqueta)', category: 'pacote', note_type: 'bloco',         label: 'Bloco (Pacote s/ Etiqueta)',         unitValue: 250   },
        { key: 'pacote_moedas',        group: 'Pacotes / Blocos (Sem Etiqueta)', category: 'pacote', note_type: 'moedas',        label: 'Moedas (Pacote s/ Etiqueta)',        unitValue: 50    },
        { key: 'pacote_moedas_miudas', group: 'Pacotes / Blocos (Sem Etiqueta)', category: 'pacote', note_type: 'moedas_miudas', label: 'Moedas Miúdas (Pacote s/ Etiqueta)', unitValue: 10    },
        // Cédulas avulsas
        { key: 'cedula_200', group: 'Cédulas Soltas (Unidades)', category: 'cedula', note_type: null, label: 'Cédula de R$ 200,00', unitValue: 200 },
        { key: 'cedula_100', group: 'Cédulas Soltas (Unidades)', category: 'cedula', note_type: null, label: 'Cédula de R$ 100,00', unitValue: 100 },
        { key: 'cedula_50',  group: 'Cédulas Soltas (Unidades)', category: 'cedula', note_type: null, label: 'Cédula de R$ 50,00',  unitValue: 50  },
        { key: 'cedula_20',  group: 'Cédulas Soltas (Unidades)', category: 'cedula', note_type: null, label: 'Cédula de R$ 20,00',  unitValue: 20  },
        { key: 'cedula_10',  group: 'Cédulas Soltas (Unidades)', category: 'cedula', note_type: null, label: 'Cédula de R$ 10,00',  unitValue: 10  },
        { key: 'cedula_5',   group: 'Cédulas Soltas (Unidades)', category: 'cedula', note_type: null, label: 'Cédula de R$ 5,00',   unitValue: 5   },
        { key: 'cedula_2',   group: 'Cédulas Soltas (Unidades)', category: 'cedula', note_type: null, label: 'Cédula de R$ 2,00',   unitValue: 2   },
        // Moedas avulsas
        { key: 'moeda_1',   group: 'Moedas Soltas (Unidades)', category: 'moeda', note_type: null, label: 'Moeda de R$ 1,00', unitValue: 1    },
        { key: 'moeda_050', group: 'Moedas Soltas (Unidades)', category: 'moeda', note_type: null, label: 'Moeda de R$ 0,50', unitValue: 0.50 },
        { key: 'moeda_025', group: 'Moedas Soltas (Unidades)', category: 'moeda', note_type: null, label: 'Moeda de R$ 0,25', unitValue: 0.25 },
        { key: 'moeda_010', group: 'Moedas Soltas (Unidades)', category: 'moeda', note_type: null, label: 'Moeda de R$ 0,10', unitValue: 0.10 },
        { key: 'moeda_005', group: 'Moedas Soltas (Unidades)', category: 'moeda', note_type: null, label: 'Moeda de R$ 0,05', unitValue: 0.05 },
        // Personalizado
        { key: 'custom', group: 'Outro / Malote Avulso', category: 'outro', note_type: null, label: 'Outro Valor / Malote Personalizado', unitValue: 0 }
    ],

    // Estado da tela
    activeMainTab: 'execucao', // 'execucao' | 'historico'
    initialized: false,
    contextData: null,
    _catalogById: new Map(),
    _catalogByCode: new Map(),
    _expectedIdSet: new Set(),
    _montadaIdSet: new Set(),

    // Estado da sessão de auditoria ativa
    startedAt: null,
    scannedLabels: [],       // [{ id, code, note_type, unit_value, status, event_name, origin_class, scanned_at }]
    unlabeledItems: [],      // [{ uid, type_key, category, note_type, label, unit_value, quantity, subtotal }]
    invalidAttempts: [],     // [{ raw_input, attempted_at, reason }]
    scannedTypeFilter: null, // null | '2' | '5' | ...
    voiceEnabled: true,
    _audioCtx: null,
    _ptVoice: undefined,
    _submitting: false,

    // Estado do histórico e modal de relatório
    historyList: [],
    currentReport: null,
    reportActiveTab: 'matriz', // 'matriz' | 'perdidas' | 'validas' | 'sem_etiqueta'
    reportLostTypeFilter: null,
    reportValidTypeFilter: null,
    reportValidOriginFilter: 'todas',

    init() {
        this._ensureStyles();
        this._ensureModals();
        this._initVoices();
        this._populateUnlabeledSelect();

        if (!this.initialized) {
            this.initialized = true;
            this._loadDraft();
            if (!this.startedAt) {
                this.startedAt = new Date().toISOString();
            }
            const respInput = document.getElementById('auditoriaResponsibleInput');
            if (respInput && !respInput.value.trim() && app.user && app.user.username) {
                respInput.value = String(app.user.username).toUpperCase();
            }
        }

        this.loadContext();
        if (this.activeMainTab === 'historico') {
            this.loadHistory();
        } else {
            setTimeout(() => this.focusScanner(), 120);
        }
    },

    // ==========================================
    // ESTILOS ESCOPADOS E MODAIS (ANEXADOS AO BODY)
    // ==========================================

    _ensureStyles() {
        if (document.getElementById('auditoriaModuleStyles')) return;
        const style = document.createElement('style');
        style.id = 'auditoriaModuleStyles';
        style.textContent = `
            #auditoriaView .aud-mode-tabs {
                display: inline-flex;
                background: var(--bg-tertiary, #171717);
                border: 1px solid var(--border-color, #262626);
                border-radius: 10px;
                padding: 0.25rem;
                gap: 0.25rem;
            }
            #auditoriaView .aud-mode-tab {
                border: none;
                background: transparent;
                color: var(--text-muted, #94a3b8);
                font-weight: 600;
                font-size: 0.86rem;
                padding: 0.48rem 0.95rem;
                border-radius: 8px;
                cursor: pointer;
                transition: all 0.18s ease;
                display: inline-flex;
                align-items: center;
                gap: 0.45rem;
            }
            #auditoriaView .aud-mode-tab.active {
                background: linear-gradient(135deg, var(--primary, #6366f1), var(--primary-dark, #4f46e5));
                color: #fff;
                box-shadow: 0 2px 10px rgba(99, 102, 241, 0.35);
            }
            #auditoriaView .aud-kpi-grid {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(205px, 1fr));
                gap: 0.9rem;
                margin-bottom: 1.1rem;
            }
            #auditoriaView .aud-kpi-card {
                background: var(--bg-tertiary, #171717);
                border: 1px solid var(--border-color, #262626);
                border-radius: 12px;
                padding: 1rem 1.1rem;
                border-left: 4px solid var(--primary, #6366f1);
            }
            #auditoriaView .aud-kpi-label {
                font-size: 0.75rem;
                font-weight: 700;
                text-transform: uppercase;
                letter-spacing: 0.03em;
                color: var(--text-muted, #94a3b8);
                margin-bottom: 0.25rem;
            }
            #auditoriaView .aud-kpi-value {
                font-size: 1.55rem;
                font-weight: 800;
                color: var(--text-primary, #f1f5f9);
                line-height: 1.15;
            }
            #auditoriaView .aud-kpi-sub {
                font-size: 0.77rem;
                color: var(--text-secondary, #cbd5e1);
                margin-top: 0.3rem;
            }
            #auditoriaView .aud-type-strip {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
                gap: 0.65rem;
                margin-bottom: 1.15rem;
            }
            #auditoriaView .aud-type-pill {
                background: var(--bg-tertiary, #171717);
                border: 1px solid var(--border-color, #262626);
                border-radius: 10px;
                padding: 0.65rem 0.8rem;
                cursor: pointer;
                user-select: none;
                transition: all 0.16s ease;
            }
            #auditoriaView .aud-type-pill:hover {
                border-color: var(--primary-light, #818cf8);
                transform: translateY(-1px);
            }
            #auditoriaView .aud-workspace-grid {
                display: grid;
                grid-template-columns: 1.35fr 1fr;
                gap: 1.15rem;
                align-items: start;
            }
            @media (max-width: 1024px) {
                #auditoriaView .aud-workspace-grid {
                    grid-template-columns: 1fr;
                }
            }
            #auditoriaView .aud-panel {
                background: var(--bg-secondary, #0a0a0a);
                border: 1px solid var(--border-color, #262626);
                border-radius: 12px;
                padding: 1.15rem;
            }
            .aud-report-tabs {
                display: flex;
                gap: 0.4rem;
                flex-wrap: wrap;
                border-bottom: 1px solid var(--border-color, #262626);
                padding-bottom: 0.65rem;
                margin-bottom: 1rem;
            }
            .aud-report-tab {
                border: 1px solid var(--border-color, #262626);
                background: var(--bg-tertiary, #171717);
                color: var(--text-secondary, #cbd5e1);
                padding: 0.45rem 0.85rem;
                border-radius: 8px;
                font-size: 0.83rem;
                font-weight: 600;
                cursor: pointer;
                transition: all 0.15s ease;
            }
            .aud-report-tab.active {
                background: var(--primary, #6366f1);
                border-color: var(--primary, #6366f1);
                color: #fff;
            }
        `;
        document.head.appendChild(style);
    },

    _ensureModals() {
        // Modal 1: Relatório Completo de Auditoria (Salvo)
        if (!document.getElementById('auditoriaReportModal')) {
            const modal = document.createElement('div');
            modal.id = 'auditoriaReportModal';
            modal.className = 'modal';
            modal.innerHTML = `
                <div class="modal-content" style="max-width: 1080px; width: 96%; max-height: 91vh; display: flex; flex-direction: column; padding: 1.5rem;">
                    <div id="auditoriaReportModalHeader" style="margin-bottom: 1rem;"></div>
                    <div id="auditoriaReportModalKpis" style="margin-bottom: 1rem;"></div>
                    <div id="auditoriaReportModalTabs" class="aud-report-tabs"></div>
                    <div id="auditoriaReportModalBody" style="flex: 1; overflow-y: auto; padding-right: 0.25rem;"></div>
                </div>
            `;
            document.body.appendChild(modal);
        }

        // Modal 2: Prévia rápida das Etiquetas ainda não bipadas durante a sessão
        if (!document.getElementById('auditoriaMissingPreviewModal')) {
            const previewModal = document.createElement('div');
            previewModal.id = 'auditoriaMissingPreviewModal';
            previewModal.className = 'modal';
            previewModal.innerHTML = `
                <div class="modal-content" style="max-width: 780px; width: 95%; max-height: 86vh; display: flex; flex-direction: column;">
                    <div class="modal-header">
                        <h2>🔎 Etiquetas Previstas no Cofre Ainda Não Bipadas</h2>
                        <button class="close-btn no-cooldown" onclick="auditoria.closeMissingPreviewModal()">&times;</button>
                    </div>
                    <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 0.85rem;">
                        Lista em tempo real das etiquetas ativas no sistema que deveriam estar no cofre e ainda não foram lidas nesta sessão. Caso não sejam encontradas até a finalização, constarão no relatório como <strong>Etiquetas Perdidas</strong>.
                    </p>
                    <div id="auditoriaMissingPreviewBody" style="flex: 1; overflow-y: auto;"></div>
                    <div style="display: flex; justify-content: flex-end; margin-top: 1rem;">
                        <button type="button" class="btn btn-secondary no-cooldown" onclick="auditoria.closeMissingPreviewModal()">Fechar</button>
                    </div>
                </div>
            `;
            document.body.appendChild(previewModal);
        }
    },

    // ==========================================
    // VOZ (SPEECH SYNTHESIS PT-BR) E BEEP DE ÁUDIO
    // ==========================================

    _initVoices() {
        try {
            if (!window.speechSynthesis) return;
            const pickVoice = () => {
                const voices = window.speechSynthesis.getVoices() || [];
                if (voices.length > 0) {
                    this._ptVoice = voices.find(v => v.lang && v.lang.toLowerCase().startsWith('pt-br'))
                        || voices.find(v => v.lang && v.lang.toLowerCase().startsWith('pt'))
                        || null;
                }
            };
            pickVoice();
            if (typeof window.speechSynthesis.onvoiceschanged !== 'undefined') {
                window.speechSynthesis.onvoiceschanged = pickVoice;
            }
        } catch (e) {}
    },

    toggleVoice() {
        this.voiceEnabled = !this.voiceEnabled;
        if (!this.voiceEnabled && window.speechSynthesis) {
            try { window.speechSynthesis.cancel(); } catch (e) {}
        }
        this._saveDraft();
        this._updateVoiceButtonUI();
        if (this.voiceEnabled) {
            this._speak('Voz ativada');
        }
        this.focusScanner();
    },

    testVoice() {
        if (!this.voiceEnabled) {
            this.voiceEnabled = true;
            this._updateVoiceButtonUI();
        }
        this._playBeep('success');
        this._speak('Áudio da auditoria pronto');
        this.focusScanner();
    },

    _updateVoiceButtonUI() {
        const btn = document.getElementById('auditoriaVoiceToggleBtn');
        if (!btn) return;
        if (this.voiceEnabled) {
            btn.innerHTML = '🔊 Voz Ativa';
            btn.style.borderColor = 'var(--success, #10b981)';
            btn.style.color = 'var(--success, #10b981)';
        } else {
            btn.innerHTML = '🔇 Voz Muda';
            btn.style.borderColor = 'var(--border-color, #262626)';
            btn.style.color = 'var(--text-muted, #94a3b8)';
        }
    },

    _speak(text) {
        if (!this.voiceEnabled || !text) return;
        setTimeout(() => {
            try {
                if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return;
                window.speechSynthesis.cancel();

                const utterance = new SpeechSynthesisUtterance(String(text));
                utterance.lang = 'pt-BR';
                utterance.rate = 1.22;
                utterance.pitch = 1.0;
                utterance.volume = 1.0;

                if (!this._ptVoice) {
                    const voices = window.speechSynthesis.getVoices() || [];
                    if (voices.length > 0) {
                        this._ptVoice = voices.find(v => v.lang && v.lang.toLowerCase().startsWith('pt-br'))
                            || voices.find(v => v.lang && v.lang.toLowerCase().startsWith('pt'))
                            || null;
                    }
                }
                if (this._ptVoice) {
                    utterance.voice = this._ptVoice;
                }

                window.speechSynthesis.speak(utterance);
            } catch (e) {}
        }, 0);
    },

    _playBeep(kind = 'success') {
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
                osc.frequency.setValueAtTime(920, now);
                gain.gain.setValueAtTime(0.11, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.10);
                osc.start(now);
                osc.stop(now + 0.11);
            } else if (kind === 'warn') {
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(340, now);
                gain.gain.setValueAtTime(0.15, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
                osc.start(now);
                osc.stop(now + 0.23);
            } else {
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(175, now);
                gain.gain.setValueAtTime(0.15, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
                osc.start(now);
                osc.stop(now + 0.30);
            }
        } catch (e) {}
    },

    // ==========================================
    // RASCUNHO LOCAL (PERSISTÊNCIA DE SESSÃO EM ANDAMENTO)
    // ==========================================

    _getDraftKey() {
        const uid = (app.user && app.user.id) ? app.user.id : 'anon';
        return `lm_auditoria_cofre_draft_${uid}`;
    },

    _saveDraft() {
        try {
            const respEl = document.getElementById('auditoriaResponsibleInput');
            const notesEl = document.getElementById('auditoriaNotesInput');
            const refModeEl = document.getElementById('auditoriaReferenceMode');
            const addValEl = document.getElementById('auditoriaAdditionalExpectedInput');
            const customValEl = document.getElementById('auditoriaCustomExpectedInput');

            const draft = {
                startedAt: this.startedAt,
                scannedLabels: this.scannedLabels,
                unlabeledItems: this.unlabeledItems,
                invalidAttempts: this.invalidAttempts,
                voiceEnabled: this.voiceEnabled,
                responsible: respEl ? respEl.value : '',
                notes: notesEl ? notesEl.value : '',
                referenceMode: refModeEl ? refModeEl.value : 'estoque_cofre',
                additionalExpected: addValEl ? addValEl.value : '',
                customExpected: customValEl ? customValEl.value : ''
            };
            localStorage.setItem(this._getDraftKey(), JSON.stringify(draft));
        } catch (e) {}
    },

    _loadDraft() {
        try {
            const raw = localStorage.getItem(this._getDraftKey());
            if (!raw) return;
            const d = JSON.parse(raw);
            if (!d || typeof d !== 'object') return;

            if (d.startedAt) this.startedAt = d.startedAt;
            if (Array.isArray(d.scannedLabels)) {
                this.scannedLabels = d.scannedLabels.filter(x => x && x.id && this._normalizeType(x.note_type));
            }
            if (Array.isArray(d.unlabeledItems)) {
                this.unlabeledItems = d.unlabeledItems.filter(x => x && Number(x.quantity) > 0 && Number(x.unit_value) > 0);
            }
            if (Array.isArray(d.invalidAttempts)) {
                this.invalidAttempts = d.invalidAttempts;
            }
            if (typeof d.voiceEnabled === 'boolean') {
                this.voiceEnabled = d.voiceEnabled;
            }

            const respEl = document.getElementById('auditoriaResponsibleInput');
            if (respEl && d.responsible) respEl.value = d.responsible;
            const notesEl = document.getElementById('auditoriaNotesInput');
            if (notesEl && d.notes) notesEl.value = d.notes;
            const refModeEl = document.getElementById('auditoriaReferenceMode');
            if (refModeEl && d.referenceMode) refModeEl.value = d.referenceMode;
            const addValEl = document.getElementById('auditoriaAdditionalExpectedInput');
            if (addValEl && d.additionalExpected !== undefined) addValEl.value = d.additionalExpected;
            const customValEl = document.getElementById('auditoriaCustomExpectedInput');
            if (customValEl && d.customExpected !== undefined) customValEl.value = d.customExpected;
        } catch (e) {}
    },

    _clearDraft() {
        try {
            localStorage.removeItem(this._getDraftKey());
        } catch (e) {}
    },

    // ==========================================
    // NAVEGAÇÃO INTERNA (NOVA AUDITORIA vs HISTÓRICO)
    // ==========================================

    switchMainTab(tab) {
        this.activeMainTab = tab === 'historico' ? 'historico' : 'execucao';
        const btnExec = document.getElementById('auditoriaTabBtnExecucao');
        const btnHist = document.getElementById('auditoriaTabBtnHistorico');
        const secExec = document.getElementById('auditoriaSectionExecucao');
        const secHist = document.getElementById('auditoriaSectionHistorico');

        if (btnExec) btnExec.classList.toggle('active', this.activeMainTab === 'execucao');
        if (btnHist) btnHist.classList.toggle('active', this.activeMainTab === 'historico');
        if (secExec) secExec.classList.toggle('hidden', this.activeMainTab !== 'execucao');
        if (secHist) secHist.classList.toggle('hidden', this.activeMainTab !== 'historico');

        if (this.activeMainTab === 'historico') {
            this.loadHistory();
        } else {
            this.renderLiveWorkspace();
            setTimeout(() => this.focusScanner(), 80);
        }
    },

    focusScanner() {
        const input = document.getElementById('auditoriaScanInput');
        if (input && this.activeMainTab === 'execucao') {
            input.focus();
        }
    },

    // ==========================================
    // CARREGAMENTO DO CONTEXTO DO COFRE E CATÁLOGO O(1)
    // ==========================================

    _normalizeType(raw) {
        const t = String(raw || '').toLowerCase().trim();
        if (t === '2' || t === 'tipo_2') return '2';
        if (t === '5' || t === 'tipo_5') return '5';
        if (t === '10' || t === 'tipo_10') return '10';
        if (t === 'bloco' || t === 'tipo_bloco') return 'bloco';
        if (t === 'moedas' || t === 'moeda' || t === 'tipo_moedas') return 'moedas';
        if (t === 'moedas_miudas' || t === 'moedas miudas' || t === 'moedas miúdas' || t === 'tipo_moedas_miudas') return 'moedas_miudas';
        return null;
    },

    async loadContext(showToastOnRefresh = false) {
        const statusBanner = document.getElementById('auditoriaContextBanner');
        if (statusBanner && !this.contextData) {
            statusBanner.innerHTML = `<span style="color: var(--text-muted);">⏳ Sincronizando fotografia atual do Cofre e catálogo de etiquetas...</span>`;
        }

        try {
            const [ctxRes, histRes] = await Promise.all([
                app.apiRequest('/api/auditoria/context'),
                app.apiRequest('/api/auditoria?limit=50')
            ]);

            if (ctxRes.ok) {
                const data = await ctxRes.json();
                this.contextData = data;
                this._ingestCatalog(data.catalog || [], (data.cofre_expected && data.cofre_expected.labels) || []);
                this._populateResponsiblesDatalist(data.responsibles_suggestions || []);
                this._reclassifyExistingScans();
            }

            if (histRes.ok) {
                const hList = await histRes.json();
                if (Array.isArray(hList)) {
                    this.historyList = hList;
                    const badge = document.getElementById('auditoriaSavedCountBadge');
                    if (badge) {
                        badge.textContent = String(hList.length);
                        badge.style.display = hList.length > 0 ? 'inline-block' : 'none';
                    }
                }
            }

            this._updateVoiceButtonUI();
            this.onReferenceModeChange(false);
            this.renderLiveWorkspace();

            if (showToastOnRefresh && typeof utils !== 'undefined' && utils.showToast) {
                utils.showToast('Dados do Cofre atualizados!', 'info');
            }
        } catch (error) {
            console.error('Erro ao carregar contexto da auditoria:', error);
            if (statusBanner) {
                statusBanner.innerHTML = `<span style="color: var(--error, #ef4444);">❌ Falha ao sincronizar contexto do Cofre: ${app.escapeHtml(error.message)}</span>`;
            }
        }
    },

    _ingestCatalog(catalogList, expectedLabels) {
        this._catalogById = new Map();
        this._catalogByCode = new Map();
        this._expectedIdSet = new Set((expectedLabels || []).map(l => Number(l.id)));
        this._montadaIdSet = new Set();

        for (const item of (catalogList || [])) {
            if (!item || !item.id) continue;
            const numId = Number(item.id);
            const normType = this._normalizeType(item.note_type);
            if (!normType) continue;
            const cfg = this.TYPE_CONFIG[normType];
            const enriched = {
                id: numId,
                code: item.code ? String(item.code).trim() : String(numId),
                note_type: normType,
                unit_value: cfg.unitValue,
                status: item.status || 'aguardando',
                event_name: item.event_name || null,
                in_cofre_expected: Boolean(item.in_cofre_expected || this._expectedIdSet.has(numId)),
                is_valid_montada: Boolean(item.is_valid_montada)
            };
            if (enriched.is_valid_montada) this._montadaIdSet.add(numId);
            this._catalogById.set(String(numId), enriched);
            if (enriched.code) {
                this._catalogByCode.set(enriched.code.toLowerCase(), enriched);
            }
        }
    },

    _reclassifyExistingScans() {
        for (const s of this.scannedLabels) {
            const numId = Number(s.id);
            if (this._expectedIdSet.has(numId)) {
                s.origin_class = 'cofre';
            } else if (this._montadaIdSet.has(numId)) {
                s.origin_class = 'montada_rua';
            } else if (this._catalogById.has(String(numId))) {
                s.origin_class = 'recuperada';
            }
        }
    },

    _populateResponsiblesDatalist(names) {
        const dl = document.getElementById('auditoriaResponsiblesList');
        if (!dl) return;
        dl.innerHTML = (names || [])
            .map(n => `<option value="${app.escapeHtml(n)}"></option>`)
            .join('');
    },

    // ==========================================
    // BIPAGEM DE ETIQUETAS COM FALA DO TIPO
    // ==========================================

    async _resolveLabelToken(rawToken) {
        const clean = String(rawToken || '').split(',')[0].trim().replace(/^#/, '');
        if (!clean) return null;

        const lower = clean.toLowerCase();
        let found = this._catalogByCode.get(lower) || null;
        if (!found && /^\d+$/.test(clean)) {
            found = this._catalogById.get(String(parseInt(clean, 10))) || null;
        }
        if (!found) {
            const prefixMatch = clean.match(/^(\d+)[uU]/);
            if (prefixMatch) {
                found = this._catalogById.get(String(parseInt(prefixMatch[1], 10))) || null;
            }
        }
        if (found) return found;

        // Fallback online para etiquetas impressas após abrir a aba
        const res = await app.apiRequest(`/api/auditoria/lookup-label?q=${encodeURIComponent(clean)}`);
        if (res && res.ok) {
            const data = await res.json();
            if (data && data.id) {
                const numId = Number(data.id);
                const normType = this._normalizeType(data.note_type);
                if (!normType) return null;
                const entry = {
                    id: numId,
                    code: data.code || String(numId),
                    note_type: normType,
                    unit_value: this.TYPE_CONFIG[normType].unitValue,
                    status: data.status || 'aguardando',
                    event_name: data.event_name || null,
                    in_cofre_expected: this._expectedIdSet.has(numId),
                    is_valid_montada: this._montadaIdSet.has(numId)
                };
                this._catalogById.set(String(numId), entry);
                this._catalogByCode.set(entry.code.toLowerCase(), entry);
                return entry;
            }
        }
        return null;
    },

    _setScannerFeedback(html, level = 'neutral') {
        const el = document.getElementById('auditoriaScanFeedback');
        if (!el) return;
        const palette = {
            neutral: { color: 'var(--text-muted, #94a3b8)', bg: 'transparent', border: 'transparent' },
            success: { color: '#34d399', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.35)' },
            warn:    { color: '#fbbf24', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.35)' },
            error:   { color: '#f87171', bg: 'rgba(239, 68, 68, 0.12)',  border: 'rgba(239, 68, 68, 0.35)' }
        };
        const st = palette[level] || palette.neutral;
        el.style.color = st.color;
        el.style.background = st.bg;
        el.style.border = st.border !== 'transparent' ? `1px solid ${st.border}` : 'none';
        el.style.padding = st.border !== 'transparent' ? '0.45rem 0.7rem' : '0.2rem 0';
        el.style.borderRadius = '7px';
        el.innerHTML = html;
    },

    async handleScanSubmit() {
        const input = document.getElementById('auditoriaScanInput');
        if (!input || this._submitting) return;

        const rawValue = input.value.trim();
        input.value = '';
        input.focus();
        if (!rawValue) return;

        if (!this.startedAt || (this.scannedLabels.length === 0 && this.unlabeledItems.length === 0)) {
            this.startedAt = this.startedAt || new Date().toISOString();
        }

        const tokens = rawValue
            .split(/[\r\n;\t ]+/)
            .map(s => s.split(',')[0].trim().replace(/^#/, ''))
            .filter(Boolean);

        if (tokens.length === 0) return;

        let addedCount = 0;
        let dupCount = 0;
        const notFoundTokens = [];
        let lastEvent = null;

        for (const token of tokens) {
            try {
                const resolved = await this._resolveLabelToken(token);
                if (!resolved) {
                    notFoundTokens.push(token);
                    this.invalidAttempts.unshift({
                        raw_input: token,
                        attempted_at: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
                        reason: 'Etiqueta não encontrada'
                    });
                    continue;
                }

                const numId = Number(resolved.id);
                const cfg = this.TYPE_CONFIG[resolved.note_type];
                if (!cfg) {
                    notFoundTokens.push(token);
                    continue;
                }

                if (this.scannedLabels.some(x => Number(x.id) === numId)) {
                    dupCount++;
                    lastEvent = { kind: 'dup', id: numId, code: resolved.code, cfg };
                    continue;
                }

                // Vacina contra erro de digitação manual (sem QR Code):
                // 1) Se digitou manualmente sem QR Code e caiu em pacote que POSSUI QR Code (Tipo 2, 5, 10 ou Bloco — ex.: digitar 48 em vez de 1048)
                // 2) Se digitou manualmente sem código completo uma Moeda/Moeda Miúda que já constava como CONSUMIDA (possível erro de dígito)
                const isQrBlockType = ['2', '5', '10', 'bloco'].includes(resolved.note_type);
                const typedExactFullCode = resolved.code && token.toLowerCase() === String(resolved.code).trim().toLowerCase();
                const currentSt = resolved.status ? String(resolved.status).toLowerCase().trim() : '';
                if (tokens.length === 1 && !typedExactFullCode) {
                    if (isQrBlockType) {
                        this._playBeep('warn');
                        const ok = confirm(
                            `⚠️ Digitação manual sem QR Code!\n\n` +
                            `O número digitado ("${token}") pertence à etiqueta #${numId} (${resolved.code || numId}), que é do tipo ${cfg.label} (pacote com QR Code).\n\n` +
                            `Se você estava digitando uma Moeda, clique em Cancelar e confira o número.\n` +
                            `Deseja realmente incluir #${numId} (${cfg.label}) na Auditoria?`
                        );
                        if (input) input.focus();
                        if (!ok) {
                            this._setScannerFeedback(
                                `🚫 Inclusão manual de <strong>#${numId}</strong> (${cfg.label}) cancelada. Bipe o QR Code ou confira o número.`,
                                'warn'
                            );
                            return;
                        }
                    } else if (currentSt === 'consumida' || currentSt === 'desfeita') {
                        this._playBeep('warn');
                        const ok = confirm(
                            `⚠️ Atenção: a etiqueta #${numId} (${cfg.label} — ${resolved.code || numId}) consta atualmente como CONSUMIDA no sistema.\n\n` +
                            `Confirma que o pacote físico #${numId} está realmente em mãos no cofre para reativá-lo?`
                        );
                        if (input) input.focus();
                        if (!ok) {
                            this._setScannerFeedback(
                                `🚫 Reativação manual de <strong>#${numId}</strong> (${cfg.label}) cancelada. Confira o número da etiqueta física.`,
                                'warn'
                            );
                            return;
                        }
                    }
                }

                let originClass = 'cofre';
                if (this._expectedIdSet.has(numId) || resolved.in_cofre_expected) {
                    originClass = 'cofre';
                } else if (this._montadaIdSet.has(numId) || resolved.is_valid_montada) {
                    originClass = 'montada_rua';
                } else {
                    originClass = 'recuperada';
                }

                const entry = {
                    id: numId,
                    code: resolved.code,
                    note_type: resolved.note_type,
                    unit_value: cfg.unitValue,
                    status: resolved.status || 'aguardando',
                    event_name: resolved.event_name || null,
                    origin_class: originClass,
                    scanned_at: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                };

                this.scannedLabels.unshift(entry);
                addedCount++;
                lastEvent = { kind: 'added', entry, cfg };
            } catch (err) {
                console.error('Erro na leitura da etiqueta na auditoria:', err);
                notFoundTokens.push(token);
            }
        }

        this._saveDraft();
        this.renderLiveWorkspace();

        if (tokens.length === 1) {
            if (addedCount === 1 && lastEvent && lastEvent.kind === 'added') {
                this._playBeep('success');
                // Falar claramente o tipo da etiqueta durante a bipagem!
                this._speak(lastEvent.cfg.spoken);

                const originNote = lastEvent.entry.origin_class === 'montada_rua'
                    ? ` • <span style="color: #fbbf24;">⚠️ Constava Em Montagem (${app.escapeHtml(lastEvent.entry.event_name || 'Rua')})</span>`
                    : (lastEvent.entry.origin_class === 'recuperada'
                        ? ` • <span style="color: #60a5fa;">♻️ Revalidada (constava ${app.escapeHtml(lastEvent.entry.status)})</span>`
                        : ` • <span>✅ Prevista no Cofre</span>`);

                this._setScannerFeedback(
                    `🔊 <strong>${lastEvent.cfg.label}</strong> (${utils.formatCurrency(lastEvent.cfg.unitValue)}) — Etiqueta <strong>#${lastEvent.entry.id}</strong> <span style="opacity:0.8;font-family:monospace;">(${app.escapeHtml(lastEvent.entry.code)})</span>${originNote}`,
                    'success'
                );
            } else if (dupCount === 1 && lastEvent && lastEvent.kind === 'dup') {
                this._playBeep('warn');
                this._speak('Repetida');
                this._setScannerFeedback(
                    `⚠️ Etiqueta repetida: <strong>#${lastEvent.id}</strong> (${lastEvent.cfg.label}) já foi bipada nesta auditoria!`,
                    'warn'
                );
            } else {
                this._playBeep('error');
                this._speak('Não encontrada');
                this._setScannerFeedback(
                    `❌ Código <strong>"${app.escapeHtml(tokens[0])}"</strong> não encontrado no cadastro de etiquetas!`,
                    'error'
                );
            }
        } else {
            if (addedCount > 0) {
                this._playBeep(notFoundTokens.length > 0 ? 'warn' : 'success');
                this._speak(`${addedCount} etiquetas lidas`);
            } else {
                this._playBeep('error');
                this._speak('Nenhuma etiqueta válida');
            }
            const parts = [`<strong>${addedCount}</strong> lida(s)`];
            if (dupCount > 0) parts.push(`<strong>${dupCount}</strong> repetida(s)`);
            if (notFoundTokens.length > 0) parts.push(`<strong>${notFoundTokens.length}</strong> não encontrada(s)`);
            this._setScannerFeedback(`📋 Lote processado: ${parts.join(' • ')}.`, notFoundTokens.length > 0 ? 'warn' : 'success');
        }
    },

    removeScannedLabel(id) {
        const numId = Number(id);
        this.scannedLabels = this.scannedLabels.filter(x => Number(x.id) !== numId);
        this._saveDraft();
        this.renderLiveWorkspace();
        this.focusScanner();
    },

    clearScannedLabels() {
        if (this.scannedLabels.length === 0) return;
        if (!confirm(`Deseja remover todas as ${this.scannedLabels.length} etiqueta(s) bipadas desta sessão?`)) return;
        this.scannedLabels = [];
        this.invalidAttempts = [];
        this.scannedTypeFilter = null;
        this._saveDraft();
        this.renderLiveWorkspace();
        this._setScannerFeedback('🧹 Lista de bipagens limpa. Pronto para nova leitura.', 'neutral');
        this.focusScanner();
    },

    toggleScannedTypeFilter(typeKey) {
        this.scannedTypeFilter = this.scannedTypeFilter === typeKey ? null : typeKey;
        this.renderLiveWorkspace();
    },

    // ==========================================
    // VALORES SEM ETIQUETA (TIPO + QUANTIDADE)
    // ==========================================

    _populateUnlabeledSelect() {
        const sel = document.getElementById('auditoriaUnlabeledTypeSelect');
        if (!sel) return;

        const groups = new Map();
        for (const item of this.UNLABELED_CATALOG) {
            if (!groups.has(item.group)) groups.set(item.group, []);
            groups.get(item.group).push(item);
        }

        let html = '';
        for (const [groupName, items] of groups.entries()) {
            html += `<optgroup label="${app.escapeHtml(groupName)}">`;
            for (const it of items) {
                const priceTag = it.unitValue > 0 ? ` — ${utils.formatCurrency(it.unitValue)}` : '';
                html += `<option value="${it.key}">${app.escapeHtml(it.label)}${priceTag}</option>`;
            }
            html += `</optgroup>`;
        }
        sel.innerHTML = html;
        this.onUnlabeledTypeChange();
    },

    onUnlabeledTypeChange() {
        const sel = document.getElementById('auditoriaUnlabeledTypeSelect');
        const customBox = document.getElementById('auditoriaUnlabeledCustomFields');
        if (!sel) return;
        const isCustom = sel.value === 'custom';
        if (customBox) {
            customBox.style.display = isCustom ? 'grid' : 'none';
        }
        this.updateUnlabeledPreview();
    },

    updateUnlabeledPreview() {
        const sel = document.getElementById('auditoriaUnlabeledTypeSelect');
        const qtyEl = document.getElementById('auditoriaUnlabeledQtyInput');
        const customValEl = document.getElementById('auditoriaUnlabeledCustomUnitValue');
        const previewEl = document.getElementById('auditoriaUnlabeledSubtotalPreview');
        if (!sel || !qtyEl || !previewEl) return;

        const qty = Math.max(0, Math.floor(Number(qtyEl.value) || 0));
        const spec = this.UNLABELED_CATALOG.find(x => x.key === sel.value);
        let unitVal = spec ? spec.unitValue : 0;
        if (sel.value === 'custom' && customValEl) {
            unitVal = Math.max(0, parseFloat(customValEl.value) || 0);
        }

        const subtotal = Math.round(qty * unitVal * 100) / 100;
        previewEl.textContent = qty > 0 && unitVal > 0
            ? `Subtotal a adicionar: ${qty} × ${utils.formatCurrency(unitVal)} = ${utils.formatCurrency(subtotal)}`
            : 'Selecione o tipo e informe a quantidade existente sem etiqueta.';
    },

    addUnlabeledItem() {
        const sel = document.getElementById('auditoriaUnlabeledTypeSelect');
        const qtyEl = document.getElementById('auditoriaUnlabeledQtyInput');
        const customDescEl = document.getElementById('auditoriaUnlabeledCustomLabel');
        const customValEl = document.getElementById('auditoriaUnlabeledCustomUnitValue');
        if (!sel || !qtyEl) return;

        const qty = Math.floor(Number(qtyEl.value) || 0);
        if (qty <= 0) {
            alert('Informe uma quantidade válida maior que zero para o valor sem etiqueta.');
            qtyEl.focus();
            return;
        }

        const spec = this.UNLABELED_CATALOG.find(x => x.key === sel.value);
        if (!spec) return;

        let label = spec.label;
        let unitValue = spec.unitValue;
        let typeKey = spec.key;

        if (spec.key === 'custom') {
            const customDesc = customDescEl ? customDescEl.value.trim() : '';
            const customUnit = customValEl ? Math.round((parseFloat(customValEl.value) || 0) * 100) / 100 : 0;
            if (!customDesc) {
                alert('Informe a descrição/tipo do valor avulso sem etiqueta.');
                if (customDescEl) customDescEl.focus();
                return;
            }
            if (customUnit <= 0) {
                alert('Informe um valor unitário maior que zero.');
                if (customValEl) customValEl.focus();
                return;
            }
            label = customDesc;
            unitValue = customUnit;
            typeKey = `custom_${customDesc.toLowerCase()}_${customUnit}`;
        }

        // Se já existir o mesmo tipo e mesmo valor unitário, somar à quantidade existente para não poluir
        const existing = this.unlabeledItems.find(
            x => x.type_key === typeKey && Math.abs(x.unit_value - unitValue) < 0.005
        );

        if (existing) {
            existing.quantity += qty;
            existing.subtotal = Math.round(existing.quantity * existing.unit_value * 100) / 100;
        } else {
            this.unlabeledItems.push({
                uid: utils.generateUUID(),
                type_key: typeKey,
                category: spec.category,
                note_type: spec.note_type || null,
                label,
                unit_value: unitValue,
                quantity: qty,
                subtotal: Math.round(qty * unitValue * 100) / 100
            });
        }

        qtyEl.value = '';
        if (spec.key === 'custom') {
            if (customDescEl) customDescEl.value = '';
            if (customValEl) customValEl.value = '';
        }
        this.updateUnlabeledPreview();
        this._saveDraft();
        this.renderLiveWorkspace();
        qtyEl.focus();
    },

    adjustUnlabeledQty(uid, delta) {
        const idx = this.unlabeledItems.findIndex(x => x.uid === uid);
        if (idx === -1) return;
        const nextQty = this.unlabeledItems[idx].quantity + delta;
        if (nextQty <= 0) {
            this.unlabeledItems.splice(idx, 1);
        } else {
            this.unlabeledItems[idx].quantity = nextQty;
            this.unlabeledItems[idx].subtotal = Math.round(nextQty * this.unlabeledItems[idx].unit_value * 100) / 100;
        }
        this._saveDraft();
        this.renderLiveWorkspace();
    },

    removeUnlabeledItem(uid) {
        this.unlabeledItems = this.unlabeledItems.filter(x => x.uid !== uid);
        this._saveDraft();
        this.renderLiveWorkspace();
    },

    clearUnlabeledItems() {
        if (this.unlabeledItems.length === 0) return;
        if (!confirm('Deseja limpar todos os valores sem etiqueta lançados nesta sessão?')) return;
        this.unlabeledItems = [];
        this._saveDraft();
        this.renderLiveWorkspace();
    },

    resetFullSession() {
        if (this.scannedLabels.length === 0 && this.unlabeledItems.length === 0) return;
        if (!confirm('Deseja reiniciar toda a sessão de auditoria atual (limpar etiquetas bipadas e valores sem etiqueta)?')) return;
        this.scannedLabels = [];
        this.unlabeledItems = [];
        this.invalidAttempts = [];
        this.scannedTypeFilter = null;
        this.startedAt = new Date().toISOString();
        const notesEl = document.getElementById('auditoriaNotesInput');
        if (notesEl) notesEl.value = '';
        const syncEl = document.getElementById('auditoriaSyncStockCheckbox');
        if (syncEl) syncEl.checked = false;
        this._clearDraft();
        this.renderLiveWorkspace();
        this._setScannerFeedback('Pronto para leitura. Bipe todas as etiquetas do cofre.', 'neutral');
        this.focusScanner();
    },

    // ==========================================
    // CÁLCULO EM TEMPO REAL E RENDERIZAÇÃO DO PAINEL
    // ==========================================

    onReferenceModeChange(shouldRender = true) {
        const refModeEl = document.getElementById('auditoriaReferenceMode');
        const addGroup = document.getElementById('auditoriaAdditionalExpectedGroup');
        const customGroup = document.getElementById('auditoriaCustomExpectedGroup');
        const mode = refModeEl ? refModeEl.value : 'estoque_cofre';

        if (addGroup) addGroup.style.display = mode === 'personalizado' ? 'none' : 'block';
        if (customGroup) customGroup.style.display = mode === 'personalizado' ? 'block' : 'none';

        this._saveDraft();
        if (shouldRender) this.renderLiveWorkspace();
    },

    _computeLiveMetrics() {
        const cofreExp = (this.contextData && this.contextData.cofre_expected) || {
            total_count: 0,
            total_value: 0,
            by_type: {},
            labels: []
        };
        const extratoSnap = (this.contextData && this.contextData.extrato_snapshot) || { available: false, saldo_liquido_cofre: 0 };
        const previsaoSnap = (this.contextData && this.contextData.previsao_blocagem) || { has_forecast: false, total_value: 0 };

        const refModeEl = document.getElementById('auditoriaReferenceMode');
        const addValEl = document.getElementById('auditoriaAdditionalExpectedInput');
        const customValEl = document.getElementById('auditoriaCustomExpectedInput');

        const refMode = refModeEl ? refModeEl.value : 'estoque_cofre';
        const addExpected = Math.max(0, Math.round((parseFloat(addValEl && addValEl.value) || 0) * 100) / 100);
        const customExpected = Math.max(0, Math.round((parseFloat(customValEl && customValEl.value) || 0) * 100) / 100);

        let baseExpected = Number(cofreExp.total_value) || 0;
        let refCaption = `${cofreExp.total_count || 0} etiqueta(s) ativa(s) no cofre`;

        if (refMode === 'extrato_liquido' && extratoSnap.available) {
            baseExpected = Number(extratoSnap.saldo_liquido_cofre) || 0;
            refCaption = 'Saldo líquido Extrato Financeiro (Extrato − Em Rua)';
        } else if (refMode === 'previsao_blocagem' && previsaoSnap.has_forecast) {
            baseExpected = Number(previsaoSnap.total_value) || 0;
            refCaption = `Meta Mensal Blocagem (${previsaoSnap.month || ''})`;
        } else if (refMode === 'personalizado') {
            baseExpected = customExpected;
            refCaption = 'Valor previsto definido manualmente';
        }

        const expectedValue = refMode === 'personalizado'
            ? baseExpected
            : Math.round((baseExpected + addExpected) * 100) / 100;

        if (addExpected > 0 && refMode !== 'personalizado') {
            refCaption += ` + ${utils.formatCurrency(addExpected)} adic.`;
        }

        const scannedIdSet = new Set();
        const scannedByType = {};
        const unlabeledPackByType = {};
        for (const t of this.ORDERED_TYPES) {
            scannedByType[t] = { count: 0, value: 0 };
            unlabeledPackByType[t] = { count: 0, value: 0 };
        }

        let scannedValue = 0;
        let recoveredCount = 0;
        let fromStreetCount = 0;

        for (const item of this.scannedLabels) {
            const numId = Number(item.id);
            scannedIdSet.add(numId);
            const t = this._normalizeType(item.note_type);
            const cfg = t ? this.TYPE_CONFIG[t] : null;
            const v = cfg ? cfg.unitValue : (Number(item.unit_value) || 0);
            scannedValue += v;
            if (t && scannedByType[t]) {
                scannedByType[t].count++;
                scannedByType[t].value += v;
            }
            if (item.origin_class === 'recuperada') recoveredCount++;
            else if (item.origin_class === 'montada_rua') fromStreetCount++;
        }
        scannedValue = Math.round(scannedValue * 100) / 100;

        let unlabeledValue = 0;
        let unlabeledUnits = 0;
        for (const u of this.unlabeledItems) {
            unlabeledValue += Number(u.subtotal) || 0;
            unlabeledUnits += Number(u.quantity) || 0;
            if (u.category === 'pacote' && u.note_type && unlabeledPackByType[u.note_type]) {
                unlabeledPackByType[u.note_type].count += Number(u.quantity) || 0;
                unlabeledPackByType[u.note_type].value += Number(u.subtotal) || 0;
            }
        }
        unlabeledValue = Math.round(unlabeledValue * 100) / 100;

        const expectedLabelsList = Array.isArray(cofreExp.labels) ? cofreExp.labels : [];
        const missingLabels = expectedLabelsList.filter(l => !scannedIdSet.has(Number(l.id)));
        const missingValue = Math.round(missingLabels.reduce((acc, l) => acc + (Number(l.unit_value) || 0), 0) * 100) / 100;

        const physicalTotal = Math.round((scannedValue + unlabeledValue) * 100) / 100;
        const divergence = Math.round((physicalTotal - expectedValue) * 100) / 100;

        return {
            cofreExp,
            expectedValue,
            refCaption,
            scannedCount: this.scannedLabels.length,
            scannedValue,
            recoveredCount,
            fromStreetCount,
            unlabeledTypesCount: this.unlabeledItems.length,
            unlabeledUnits,
            unlabeledValue,
            physicalTotal,
            divergence,
            missingLabels,
            missingCount: missingLabels.length,
            missingValue,
            scannedByType,
            unlabeledPackByType
        };
    },

    renderLiveWorkspace() {
        const m = this._computeLiveMetrics();

        // 1. Banner de Contexto (Última Auditoria + Em Montagem na Rua)
        const bannerEl = document.getElementById('auditoriaContextBanner');
        if (bannerEl && this.contextData) {
            const street = this.contextData.street_mounted || { total_count: 0, total_value: 0, active_events_count: 0 };
            const last = this.contextData.last_audit;

            const streetHtml = `<span>📦 <strong>Fora do Cofre (Em Montagem na Rua):</strong> ${street.total_count} etiqueta(s) (${utils.formatCurrency(street.total_value)}) em ${street.active_events_count} evento(s) ativo(s)</span>`;
            let lastHtml = `<span style="color: var(--text-muted);">Nenhuma auditoria salva anteriormente</span>`;
            if (last) {
                const dtFmt = utils.formatDateTime(last.created_at);
                const stIcon = last.status_result === 'conforme' ? '✅' : (last.status_result === 'falta' ? '🔴' : '🔵');
                lastHtml = `<span>${stIcon} <strong>Última Auditoria (${app.escapeHtml(last.protocol)}):</strong> ${dtFmt} por <strong>${app.escapeHtml(last.responsible_name)}</strong> <a href="javascript:void(0)" onclick="auditoria.openReportById('${app.escapeHtml(String(last.id))}')" style="color: var(--primary-light); text-decoration: underline; margin-left: 0.3rem;">Ver relatório</a></span>`;
            }

            bannerEl.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.65rem;">
                    ${streetHtml}
                    ${lastHtml}
                </div>
            `;
        }

        // 2. KPIs Principais Ao Vivo
        const elExp = document.getElementById('audKpiExpectedVal');
        const elExpSub = document.getElementById('audKpiExpectedSub');
        if (elExp) elExp.textContent = utils.formatCurrency(m.expectedValue);
        if (elExpSub) elExpSub.textContent = m.refCaption;

        const elRead = document.getElementById('audKpiScannedVal');
        const elReadSub = document.getElementById('audKpiScannedSub');
        if (elRead) elRead.textContent = utils.formatCurrency(m.scannedValue);
        if (elReadSub) {
            const extraTags = [];
            if (m.recoveredCount > 0) extraTags.push(`${m.recoveredCount} revalidada(s)`);
            if (m.fromStreetCount > 0) extraTags.push(`${m.fromStreetCount} de rua`);
            elReadSub.textContent = `${m.scannedCount} etiqueta(s) válida(s)${extraTags.length ? ' • ' + extraTags.join(', ') : ''}`;
        }

        const elUnlab = document.getElementById('audKpiUnlabeledVal');
        const elUnlabSub = document.getElementById('audKpiUnlabeledSub');
        if (elUnlab) elUnlab.textContent = utils.formatCurrency(m.unlabeledValue);
        if (elUnlabSub) elUnlabSub.textContent = `${m.unlabeledUnits} un. em ${m.unlabeledTypesCount} tipo(s) s/ etiqueta`;

        const elPhys = document.getElementById('audKpiPhysicalVal');
        const elPhysSub = document.getElementById('audKpiPhysicalSub');
        if (elPhys) elPhys.textContent = utils.formatCurrency(m.physicalTotal);
        if (elPhysSub) {
            const pct = m.expectedValue > 0 ? Math.min(999, Math.round((m.physicalTotal / m.expectedValue) * 1000) / 10) : 100;
            elPhysSub.textContent = `Cobertura física: ${pct.toLocaleString('pt-BR')}% do previsto`;
        }

        const cardDiv = document.getElementById('audKpiDivergenceCard');
        const elDiv = document.getElementById('audKpiDivergenceVal');
        const elDivSub = document.getElementById('audKpiDivergenceSub');
        if (elDiv && cardDiv) {
            const sign = m.divergence > 0.009 ? '+' : '';
            elDiv.textContent = `${sign}${utils.formatCurrency(m.divergence)}`;
            if (Math.abs(m.divergence) < 0.01) {
                cardDiv.style.borderLeftColor = 'var(--success, #10b981)';
                elDiv.style.color = 'var(--success, #10b981)';
            } else if (m.divergence < 0) {
                cardDiv.style.borderLeftColor = 'var(--error, #ef4444)';
                elDiv.style.color = 'var(--error, #ef4444)';
            } else {
                cardDiv.style.borderLeftColor = '#3b82f6';
                elDiv.style.color = '#60a5fa';
            }
        }
        if (elDivSub) {
            if (m.missingCount > 0) {
                elDivSub.innerHTML = `<a href="javascript:void(0)" onclick="auditoria.openMissingPreviewModal()" style="color: #fbbf24; text-decoration: underline; font-weight: 600;">🔎 Faltam bipar ${m.missingCount} etiqueta(s) (${utils.formatCurrency(m.missingValue)})</a>`;
            } else {
                elDivSub.innerHTML = `<span style="color: var(--success, #10b981); font-weight: 600;">✅ 100% das etiquetas previstas no cofre foram lidas</span>`;
            }
        }

        // 3. Faixa de Progresso por Tipo de Bloco (6 Tipos)
        const stripEl = document.getElementById('auditoriaTypeProgressStrip');
        if (stripEl) {
            let stripHtml = '';
            for (const t of this.ORDERED_TYPES) {
                const cfg = this.TYPE_CONFIG[t];
                const expCount = (m.cofreExp.by_type && m.cofreExp.by_type[t]) ? m.cofreExp.by_type[t].count : 0;
                const readCount = m.scannedByType[t].count;
                const unlabCount = m.unlabeledPackByType[t].count;
                const isActive = this.scannedTypeFilter === t;
                const pct = expCount > 0 ? Math.min(100, Math.round((readCount / expCount) * 100)) : (readCount > 0 ? 100 : 0);
                const missingType = Math.max(0, expCount - readCount);

                stripHtml += `
                    <div class="aud-type-pill" onclick="auditoria.toggleScannedTypeFilter('${t}')"
                        style="border-left: 4px solid ${cfg.color}; ${isActive ? `background: rgba(99, 102, 241, 0.16); border-color: ${cfg.color};` : ''}"
                        title="Clique para filtrar etiquetas lidas de ${cfg.label}">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
                            <span style="font-size: 0.76rem; font-weight: 700; color: ${cfg.textColor}; text-transform: uppercase;">${cfg.label}</span>
                            <span style="font-size: 0.7rem; color: var(--text-muted);">R$ ${cfg.unitValue}</span>
                        </div>
                        <div style="display: flex; justify-content: space-between; align-items: baseline;">
                            <span style="font-size: 1.25rem; font-weight: 800; color: var(--text-primary);">${readCount} <span style="font-size: 0.82rem; font-weight: 600; color: var(--text-muted);">/ ${expCount}</span></span>
                            ${unlabCount > 0 ? `<span style="font-size: 0.7rem; padding: 0.1rem 0.38rem; border-radius: 999px; background: rgba(245, 158, 11, 0.18); color: #fbbf24; font-weight: 700;">+${unlabCount} s/ etq</span>` : (missingType === 0 && expCount > 0 ? `<span style="font-size: 0.75rem; color: var(--success);">✅</span>` : `<span style="font-size: 0.72rem; color: var(--text-muted);">${missingType > 0 ? `-${missingType}` : '0'}</span>`)}
                        </div>
                        <div style="width: 100%; height: 5px; background: rgba(255,255,255,0.07); border-radius: 4px; overflow: hidden; margin-top: 0.38rem;">
                            <div style="width: ${pct}%; height: 100%; background: ${cfg.color}; transition: width 0.25s ease;"></div>
                        </div>
                    </div>
                `;
            }
            stripEl.innerHTML = stripHtml;
        }

        // 4. Tabela de Etiquetas Bipadas
        this._renderScannedTable();

        // 5. Lista de Valores Sem Etiqueta
        this._renderUnlabeledList();
    },

    _renderScannedTable() {
        const tbody = document.getElementById('auditoriaScannedTableBody');
        const countEl = document.getElementById('auditoriaScannedCountBadge');
        const filterTag = document.getElementById('auditoriaActiveTypeFilterTag');
        if (!tbody) return;

        if (countEl) countEl.textContent = String(this.scannedLabels.length);
        if (filterTag) {
            if (this.scannedTypeFilter && this.TYPE_CONFIG[this.scannedTypeFilter]) {
                filterTag.style.display = 'inline-block';
                filterTag.textContent = `${this.TYPE_CONFIG[this.scannedTypeFilter].label} ✕`;
            } else {
                filterTag.style.display = 'none';
            }
        }

        const searchEl = document.getElementById('auditoriaSearchScannedInput');
        const q = searchEl ? searchEl.value.trim().toLowerCase() : '';

        const filtered = this.scannedLabels.filter(item => {
            if (this.scannedTypeFilter && item.note_type !== this.scannedTypeFilter) return false;
            if (!q) return true;
            const cfg = this.TYPE_CONFIG[item.note_type];
            return String(item.id).includes(q)
                || String(item.code || '').toLowerCase().includes(q)
                || (cfg && cfg.label.toLowerCase().includes(q))
                || String(item.event_name || '').toLowerCase().includes(q);
        });

        if (filtered.length === 0) {
            const msg = this.scannedLabels.length === 0
                ? 'Nenhuma etiqueta bipada ainda. Posicione o cursor acima e bipe todas as etiquetas físicas do cofre.'
                : 'Nenhuma etiqueta bipada corresponde ao filtro selecionado.';
            tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 1.75rem 1rem;">${msg}</td></tr>`;
            return;
        }

        const total = filtered.length;
        tbody.innerHTML = filtered.map((item, idx) => {
            const cfg = this.TYPE_CONFIG[item.note_type] || { label: item.note_type, color: '#888', textColor: '#ccc', unitValue: item.unit_value || 0 };
            let originBadge = `<span style="font-size: 0.72rem; padding: 0.12rem 0.45rem; border-radius: 4px; background: rgba(16, 185, 129, 0.15); color: #34d399; font-weight: 600;">No Cofre</span>`;
            if (item.origin_class === 'montada_rua') {
                originBadge = `<span style="font-size: 0.72rem; padding: 0.12rem 0.45rem; border-radius: 4px; background: rgba(245, 158, 11, 0.16); color: #fbbf24; font-weight: 600;" title="Evento: ${app.escapeHtml(item.event_name || 'Ativo')}">⚠️ Constava Rua</span>`;
            } else if (item.origin_class === 'recuperada') {
                originBadge = `<span style="font-size: 0.72rem; padding: 0.12rem 0.45rem; border-radius: 4px; background: rgba(59, 130, 246, 0.16); color: #60a5fa; font-weight: 600;" title="Status anterior: ${app.escapeHtml(item.status)}">♻️ Revalidada</span>`;
            }

            return `
                <tr>
                    <td style="padding: 0.45rem 0.55rem; text-align: center; color: var(--text-muted); font-size: 0.78rem;">${total - idx}</td>
                    <td style="padding: 0.45rem 0.55rem; font-family: monospace; font-weight: 700;">
                        #${item.id}
                        <div style="font-size: 0.73rem; color: var(--text-muted); font-weight: 400;">${app.escapeHtml(item.code)}</div>
                    </td>
                    <td style="padding: 0.45rem 0.55rem;">
                        <span style="display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: ${cfg.color}; margin-right: 0.35rem;"></span>
                        <strong style="color: ${cfg.textColor}; font-size: 0.85rem;">${cfg.label}</strong>
                    </td>
                    <td style="padding: 0.45rem 0.55rem; text-align: center;">${originBadge}</td>
                    <td style="padding: 0.45rem 0.55rem; text-align: right; font-weight: 700; white-space: nowrap;">${utils.formatCurrency(cfg.unitValue)}</td>
                    <td style="padding: 0.45rem 0.55rem; text-align: center;">
                        <button type="button" class="btn btn-secondary no-cooldown" style="padding: 0.18rem 0.5rem; font-size: 0.75rem; color: var(--error, #ef4444);" onclick="auditoria.removeScannedLabel(${item.id})" title="Remover leitura">✕</button>
                    </td>
                </tr>
            `;
        }).join('');
    },

    _renderUnlabeledList() {
        const container = document.getElementById('auditoriaUnlabeledListContainer');
        const totalBadge = document.getElementById('auditoriaUnlabeledTotalBadge');
        if (!container) return;

        const sum = Math.round(this.unlabeledItems.reduce((acc, x) => acc + (Number(x.subtotal) || 0), 0) * 100) / 100;
        if (totalBadge) totalBadge.textContent = utils.formatCurrency(sum);

        if (this.unlabeledItems.length === 0) {
            container.innerHTML = `<div style="text-align: center; color: var(--text-muted); font-size: 0.84rem; padding: 1.25rem 0.75rem;">Nenhum valor sem etiqueta adicionado. Selecione o tipo e a quantidade acima caso haja numerário ou pacotes sem etiqueta no cofre.</div>`;
            return;
        }

        const catColors = {
            pacote: '#f59e0b',
            cedula: '#10b981',
            moeda: '#3b82f6',
            outro: '#a855f7'
        };

        container.innerHTML = this.unlabeledItems.map(item => {
            let accent = catColors[item.category] || 'var(--primary)';
            if (item.category === 'pacote' && item.note_type && this.TYPE_CONFIG[item.note_type]) {
                accent = this.TYPE_CONFIG[item.note_type].color;
            }
            return `
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; padding: 0.5rem 0.65rem; background: var(--bg-tertiary, #171717); border: 1px solid var(--border-color, #262626); border-left: 3px solid ${accent}; border-radius: 8px; margin-bottom: 0.4rem;">
                    <div style="min-width: 0; flex: 1;">
                        <div style="font-weight: 700; font-size: 0.85rem; color: var(--text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${app.escapeHtml(item.label)}</div>
                        <div style="font-size: 0.75rem; color: var(--text-muted);">${item.quantity} × ${utils.formatCurrency(item.unit_value)}</div>
                    </div>
                    <div style="display: flex; align-items: center; gap: 0.35rem;">
                        <button type="button" class="btn btn-secondary no-cooldown" style="padding: 0.12rem 0.45rem; font-size: 0.8rem;" onclick="auditoria.adjustUnlabeledQty('${item.uid}', -1)" title="Diminuir 1">−</button>
                        <span style="min-width: 26px; text-align: center; font-weight: 800; font-size: 0.86rem;">${item.quantity}</span>
                        <button type="button" class="btn btn-secondary no-cooldown" style="padding: 0.12rem 0.45rem; font-size: 0.8rem;" onclick="auditoria.adjustUnlabeledQty('${item.uid}', 1)" title="Aumentar 1">+</button>
                        <strong style="min-width: 86px; text-align: right; font-size: 0.86rem; color: #fbbf24;">${utils.formatCurrency(item.subtotal)}</strong>
                        <button type="button" class="btn btn-secondary no-cooldown" style="padding: 0.12rem 0.45rem; font-size: 0.75rem; color: var(--error, #ef4444);" onclick="auditoria.removeUnlabeledItem('${item.uid}')" title="Remover">✕</button>
                    </div>
                </div>
            `;
        }).join('');
    },

    // ==========================================
    // PRÉVIA RÁPIDA DE FALTANTES DURANTE A AUDITORIA
    // ==========================================

    openMissingPreviewModal() {
        this._ensureModals();
        const m = this._computeLiveMetrics();
        const body = document.getElementById('auditoriaMissingPreviewBody');
        if (!body) return;

        if (m.missingLabels.length === 0) {
            body.innerHTML = `<div style="text-align: center; padding: 2rem; color: var(--success, #10b981); font-weight: 700;">✅ Todas as etiquetas previstas no cofre já foram bipadas!</div>`;
        } else {
            const byTypeGroups = {};
            for (const l of m.missingLabels) {
                if (!byTypeGroups[l.note_type]) byTypeGroups[l.note_type] = [];
                byTypeGroups[l.note_type].push(l);
            }

            let summaryBadges = '<div style="display: flex; flex-wrap: wrap; gap: 0.45rem; margin-bottom: 0.85rem;">';
            for (const t of this.ORDERED_TYPES) {
                const arr = byTypeGroups[t] || [];
                if (arr.length === 0) continue;
                const cfg = this.TYPE_CONFIG[t];
                summaryBadges += `<span style="font-size: 0.78rem; padding: 0.22rem 0.6rem; border-radius: 999px; background: var(--bg-tertiary); border: 1px solid ${cfg.color}; color: ${cfg.textColor}; font-weight: 700;">${cfg.label}: ${arr.length} (${utils.formatCurrency(arr.length * cfg.unitValue)})</span>`;
            }
            summaryBadges += '</div>';

            const rows = m.missingLabels.map(l => {
                const cfg = this.TYPE_CONFIG[l.note_type] || { label: l.note_type, color: '#888', textColor: '#ccc', unitValue: l.unit_value };
                const genFmt = l.generation_datetime ? utils.formatDateTime(l.generation_datetime) : '-';
                return `
                    <tr>
                        <td style="padding: 0.45rem 0.6rem; font-family: monospace; font-weight: 700;">#${l.id}</td>
                        <td style="padding: 0.45rem 0.6rem; font-family: monospace; font-size: 0.8rem; color: var(--text-muted);">${app.escapeHtml(l.code)}</td>
                        <td style="padding: 0.45rem 0.6rem;"><strong style="color: ${cfg.textColor};">${cfg.label}</strong></td>
                        <td style="padding: 0.45rem 0.6rem; font-size: 0.8rem; color: var(--text-secondary);">${app.escapeHtml(l.status || 'aguardando')}${l.event_name ? ` (${app.escapeHtml(l.event_name)})` : ''}</td>
                        <td style="padding: 0.45rem 0.6rem; font-size: 0.78rem; color: var(--text-muted);">${genFmt}</td>
                        <td style="padding: 0.45rem 0.6rem; text-align: right; font-weight: 700;">${utils.formatCurrency(cfg.unitValue)}</td>
                    </tr>
                `;
            }).join('');

            body.innerHTML = `
                ${summaryBadges}
                <div style="border: 1px solid var(--border-color); border-radius: 8px; overflow: hidden;">
                    <table style="width: 100%; font-size: 0.84rem; margin: 0;">
                        <thead>
                            <tr style="background: var(--bg-secondary);">
                                <th style="padding: 0.5rem 0.6rem;">ID</th>
                                <th style="padding: 0.5rem 0.6rem;">Código QR</th>
                                <th style="padding: 0.5rem 0.6rem;">Tipo</th>
                                <th style="padding: 0.5rem 0.6rem;">Status Atual</th>
                                <th style="padding: 0.5rem 0.6rem;">Gerada em</th>
                                <th style="padding: 0.5rem 0.6rem; text-align: right;">Valor</th>
                            </tr>
                        </thead>
                        <tbody>${rows}</tbody>
                    </table>
                </div>
            `;
        }

        document.getElementById('auditoriaMissingPreviewModal').classList.add('active');
    },

    closeMissingPreviewModal() {
        const m = document.getElementById('auditoriaMissingPreviewModal');
        if (m) m.classList.remove('active');
        this.focusScanner();
    },

    // ==========================================
    // SUBMISSÃO E GERAÇÃO DO RELATÓRIO OFICIAL SALVO
    // ==========================================

    async submitAudit() {
        if (this._submitting) return;

        // Processar eventual código pendente no input do scanner
        const scanInput = document.getElementById('auditoriaScanInput');
        if (scanInput && scanInput.value.trim()) {
            await this.handleScanSubmit();
        }

        const respEl = document.getElementById('auditoriaResponsibleInput');
        const responsible = respEl ? respEl.value.trim() : '';
        if (!responsible) {
            alert('Por favor, informe o Responsável pela Auditoria antes de gerar e salvar o relatório.');
            if (respEl) respEl.focus();
            return;
        }

        if (this.scannedLabels.length === 0 && this.unlabeledItems.length === 0) {
            if (!confirm('Nenhuma etiqueta foi bipada e nenhum valor sem etiqueta foi informado (Total Físico = R$ 0,00).\n\nDeseja realmente gerar o relatório com cofre zerado?')) {
                return;
            }
        }

        const m = this._computeLiveMetrics();
        const syncEl = document.getElementById('auditoriaSyncStockCheckbox');
        const shouldSync = Boolean(syncEl && syncEl.checked);
        const notesEl = document.getElementById('auditoriaNotesInput');
        const notes = notesEl ? notesEl.value.trim() : '';
        const refModeEl = document.getElementById('auditoriaReferenceMode');
        const addValEl = document.getElementById('auditoriaAdditionalExpectedInput');
        const customValEl = document.getElementById('auditoriaCustomExpectedInput');

        const sign = m.divergence > 0.009 ? '+' : '';
        const confirmText =
            `Confirmar geração e salvamento do Relatório de Auditoria do Cofre?\n\n` +
            `• Responsável: ${responsible}\n` +
            `• Valor Previsto: ${utils.formatCurrency(m.expectedValue)}\n` +
            `• Valores Lidos (${m.scannedCount} etiquetas): ${utils.formatCurrency(m.scannedValue)}\n` +
            `• Valores Sem Etiqueta: ${utils.formatCurrency(m.unlabeledValue)}\n` +
            `• Total Físico no Cofre: ${utils.formatCurrency(m.physicalTotal)}\n` +
            `• Etiquetas Perdidas / Não Encontradas: ${m.missingCount} (${utils.formatCurrency(m.missingValue)})\n` +
            `• Divergência Apurada: ${sign}${utils.formatCurrency(m.divergence)}\n` +
            (shouldSync ? `\n⚠️ ATENÇÃO: A opção de sincronizar estoque está MARCADA — as ${m.missingCount} etiquetas não lidas serão baixadas como 'consumida' no sistema.` : `\n(O relatório será salvo para consultas futuras sem alterar os status atuais das etiquetas.)`);

        if (!confirm(confirmText)) return;

        const btn = document.getElementById('btnFinalizeVaultAudit');
        const origHtml = btn ? btn.innerHTML : '';
        this._submitting = true;
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '⏳ Gerando e Salvando Relatório...';
        }

        try {
            const payload = {
                responsible_name: responsible,
                started_at: this.startedAt || new Date().toISOString(),
                scanned_items: this.scannedLabels.map(x => ({
                    id: Number(x.id),
                    code: x.code,
                    scanned_at: x.scanned_at
                })),
                unlabeled_items: this.unlabeledItems.map(u => ({
                    type_key: u.type_key,
                    category: u.category,
                    note_type: u.note_type,
                    label: u.label,
                    unit_value: u.unit_value,
                    quantity: u.quantity
                })),
                reference_mode: refModeEl ? refModeEl.value : 'estoque_cofre',
                additional_expected_value: addValEl ? (parseFloat(addValEl.value) || 0) : 0,
                custom_expected_value: customValEl ? (parseFloat(customValEl.value) || 0) : 0,
                invalid_attempts: this.invalidAttempts,
                notes,
                sync_cofre_stock: shouldSync
            };

            const res = await app.apiRequest('/api/auditoria', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert('Erro ao salvar auditoria: ' + (data.error || 'Falha desconhecida'));
                return;
            }

            // Limpar rascunho da sessão concluída
            this.scannedLabels = [];
            this.unlabeledItems = [];
            this.invalidAttempts = [];
            this.scannedTypeFilter = null;
            this.startedAt = new Date().toISOString();
            if (notesEl) notesEl.value = '';
            if (syncEl) syncEl.checked = false;
            this._clearDraft();

            if (shouldSync && app.invalidateCacheFor) {
                app.invalidateCacheFor('/api/blocagem');
                app.invalidateCacheFor('/api/labels');
                if (typeof montagem !== 'undefined') montagem.labelsCache = null;
                if (typeof desmontagem !== 'undefined') desmontagem.labelsCache = null;
            }

            await this.loadContext();
            if (typeof utils !== 'undefined' && utils.showToast) {
                utils.showToast(`Relatório ${data.audit ? data.audit.protocol : ''} salvo com sucesso!`, 'success');
            }

            if (data.audit) {
                this.showReportModal(data.audit);
            }
        } catch (error) {
            console.error('Erro ao finalizar auditoria:', error);
            alert('Falha de conexão ao salvar auditoria: ' + error.message);
        } finally {
            this._submitting = false;
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = origHtml;
            }
        }
    },

    // ==========================================
    // HISTÓRICO DE AUDITORIAS SALVAS
    // ==========================================

    async loadHistory() {
        const tbody = document.getElementById('auditoriaHistoryTableBody');
        if (tbody) {
            tbody.innerHTML = `<tr><td colspan="9" style="text-align: center; padding: 2rem; color: var(--text-muted);">⏳ Carregando relatórios de auditoria salvos...</td></tr>`;
        }

        try {
            const params = new URLSearchParams();
            const startEl = document.getElementById('audHistStartDate');
            const endEl = document.getElementById('audHistEndDate');
            const statusEl = document.getElementById('audHistStatusFilter');
            const searchEl = document.getElementById('audHistSearchInput');

            if (startEl && startEl.value) params.append('start_date', startEl.value);
            if (endEl && endEl.value) params.append('end_date', endEl.value);
            if (statusEl && statusEl.value && statusEl.value !== 'todos') params.append('status_result', statusEl.value);
            if (searchEl && searchEl.value.trim()) params.append('responsible', searchEl.value.trim());

            const res = await app.apiRequest('/api/auditoria?' + params.toString());
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                if (tbody) tbody.innerHTML = `<tr><td colspan="9" style="text-align: center; padding: 1.5rem; color: var(--error);">${app.escapeHtml(err.error || 'Erro ao carregar histórico')}</td></tr>`;
                return;
            }

            const list = await res.json();
            this.historyList = Array.isArray(list) ? list : [];

            const badge = document.getElementById('auditoriaSavedCountBadge');
            if (badge && (!startEl || !startEl.value) && (!endEl || !endEl.value) && (!searchEl || !searchEl.value.trim()) && (!statusEl || statusEl.value === 'todos')) {
                badge.textContent = String(this.historyList.length);
                badge.style.display = this.historyList.length > 0 ? 'inline-block' : 'none';
            }

            this.renderHistoryTable();
        } catch (error) {
            console.error('Erro ao carregar histórico de auditorias:', error);
            if (tbody) tbody.innerHTML = `<tr><td colspan="9" style="text-align: center; padding: 1.5rem; color: var(--error);">Falha de conexão: ${app.escapeHtml(error.message)}</td></tr>`;
        }
    },

    renderHistoryTable() {
        const tbody = document.getElementById('auditoriaHistoryTableBody');
        const summaryBar = document.getElementById('auditoriaHistorySummaryBar');
        if (!tbody) return;

        const list = this.historyList || [];
        if (summaryBar) {
            const total = list.length;
            const conformes = list.filter(x => x.status_result === 'conforme').length;
            const faltas = list.filter(x => x.status_result === 'falta').length;
            const sobras = list.filter(x => x.status_result === 'sobra').length;
            summaryBar.innerHTML = `
                <div style="display: flex; gap: 0.65rem; flex-wrap: wrap; margin-bottom: 1rem;">
                    <span style="font-size: 0.8rem; padding: 0.3rem 0.7rem; border-radius: 6px; background: var(--bg-tertiary); border: 1px solid var(--border-color);">📋 Total: <strong>${total}</strong></span>
                    <span style="font-size: 0.8rem; padding: 0.3rem 0.7rem; border-radius: 6px; background: rgba(16, 185, 129, 0.1); border: 1px solid rgba(16, 185, 129, 0.3); color: #34d399;">✅ Conformes: <strong>${conformes}</strong></span>
                    <span style="font-size: 0.8rem; padding: 0.3rem 0.7rem; border-radius: 6px; background: rgba(239, 68, 68, 0.1); border: 1px solid rgba(239, 68, 68, 0.3); color: #f87171;">🔴 Com Falta: <strong>${faltas}</strong></span>
                    <span style="font-size: 0.8rem; padding: 0.3rem 0.7rem; border-radius: 6px; background: rgba(59, 130, 246, 0.1); border: 1px solid rgba(59, 130, 246, 0.3); color: #60a5fa;">🔵 Com Sobra: <strong>${sobras}</strong></span>
                </div>
            `;
        }

        if (list.length === 0) {
            tbody.innerHTML = `<tr><td colspan="9" style="text-align: center; padding: 2.25rem; color: var(--text-muted);">Nenhum relatório de auditoria encontrado para os filtros informados.</td></tr>`;
            return;
        }

        const isMaster = Boolean(app.user && app.user.role === 'master');

        tbody.innerHTML = list.map(item => {
            const diff = Number(item.divergence_value) || 0;
            const sign = diff > 0.009 ? '+' : '';
            let diffColor = 'var(--success, #10b981)';
            let statusBadge = `<span style="font-size: 0.73rem; padding: 0.18rem 0.55rem; border-radius: 999px; background: rgba(16, 185, 129, 0.16); color: #34d399; font-weight: 700;">✅ Conforme</span>`;
            if (item.status_result === 'falta') {
                diffColor = 'var(--error, #ef4444)';
                statusBadge = `<span style="font-size: 0.73rem; padding: 0.18rem 0.55rem; border-radius: 999px; background: rgba(239, 68, 68, 0.16); color: #f87171; font-weight: 700;">🔴 Falta</span>`;
            } else if (item.status_result === 'sobra') {
                diffColor = '#60a5fa';
                statusBadge = `<span style="font-size: 0.73rem; padding: 0.18rem 0.55rem; border-radius: 999px; background: rgba(59, 130, 246, 0.16); color: #60a5fa; font-weight: 700;">🔵 Sobra</span>`;
            }

            return `
                <tr style="cursor: pointer;" onclick="auditoria.openReportById('${app.escapeHtml(String(item.id))}')" title="Clique para abrir o relatório completo">
                    <td style="font-family: monospace; font-weight: 800; color: var(--primary-light); white-space: nowrap;">${app.escapeHtml(item.protocol)}</td>
                    <td style="white-space: nowrap; font-size: 0.85rem;">${utils.formatDateTime(item.created_at)}</td>
                    <td>
                        <strong style="color: var(--text-primary);">${app.escapeHtml(item.responsible_name)}</strong>
                        ${item.stock_synced ? `<span style="display: inline-block; margin-left: 0.35rem; font-size: 0.68rem; padding: 0.08rem 0.38rem; border-radius: 4px; background: rgba(99, 102, 241, 0.18); color: var(--primary-light);" title="Estoque do cofre sincronizado nesta auditoria">🔄 Estoque</span>` : ''}
                    </td>
                    <td style="text-align: right; font-weight: 600; white-space: nowrap;">${utils.formatCurrency(item.expected_value)}</td>
                    <td style="text-align: right; white-space: nowrap;">
                        <strong>${utils.formatCurrency(item.scanned_valid_value)}</strong>
                        <div style="font-size: 0.73rem; color: var(--text-muted);">${item.scanned_valid_count} válida(s)</div>
                    </td>
                    <td style="text-align: right; white-space: nowrap;">
                        <strong style="color: #fbbf24;">${utils.formatCurrency(item.unlabeled_value)}</strong>
                        <div style="font-size: 0.73rem; color: var(--text-muted);">${item.unlabeled_total_units || 0} un.</div>
                    </td>
                    <td style="text-align: center; white-space: nowrap;">
                        <strong style="color: ${item.lost_labels_count > 0 ? 'var(--error, #ef4444)' : 'var(--text-muted)'};">${item.lost_labels_count}</strong>
                        ${item.lost_labels_count > 0 ? `<div style="font-size: 0.72rem; color: var(--error, #ef4444);">${utils.formatCurrency(item.lost_labels_value)}</div>` : ''}
                    </td>
                    <td style="text-align: right; white-space: nowrap;">
                        <div style="font-weight: 800; color: ${diffColor};">${sign}${utils.formatCurrency(diff)}</div>
                        <div style="margin-top: 0.15rem;">${statusBadge}</div>
                    </td>
                    <td style="text-align: center; white-space: nowrap;" onclick="event.stopPropagation();">
                        <button type="button" class="btn btn-primary btn-sm no-cooldown" style="padding: 0.32rem 0.7rem; font-size: 0.78rem;" onclick="auditoria.openReportById('${app.escapeHtml(String(item.id))}')">📄 Relatório</button>
                        ${isMaster ? `<button type="button" class="btn btn-secondary btn-sm no-cooldown" style="padding: 0.32rem 0.55rem; font-size: 0.78rem; color: var(--error); margin-left: 0.25rem;" onclick="auditoria.deleteReport('${app.escapeHtml(String(item.id))}', '${app.escapeHtml(item.protocol)}')" title="Excluir relatório">🗑️</button>` : ''}
                    </td>
                </tr>
            `;
        }).join('');
    },

    async openReportById(id) {
        if (!id) return;
        app.showLoading('Carregando relatório de auditoria...');
        try {
            const res = await app.apiRequest(`/api/auditoria/${encodeURIComponent(id)}`);
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert(data.error || 'Não foi possível carregar o relatório.');
                return;
            }
            this.showReportModal(data);
        } catch (error) {
            alert('Erro de conexão ao abrir relatório: ' + error.message);
        } finally {
            app.hideLoading();
        }
    },

    async deleteReport(id, protocol) {
        if (!confirm(`Deseja realmente excluir permanentemente o relatório ${protocol}?`)) return;
        try {
            const res = await app.apiRequest(`/api/auditoria/${encodeURIComponent(id)}`, { method: 'DELETE' });
            if (res.ok) {
                if (typeof utils !== 'undefined' && utils.showToast) {
                    utils.showToast(`Relatório ${protocol} excluído.`, 'info');
                }
                this.loadHistory();
                this.loadContext();
            } else {
                const err = await res.json().catch(() => ({}));
                alert(err.error || 'Erro ao excluir relatório.');
            }
        } catch (error) {
            alert('Falha ao excluir relatório: ' + error.message);
        }
    },

    // ==========================================
    // MODAL DO RELATÓRIO OFICIAL DE AUDITORIA (ORGANIZADO EM ABAS, ZERO POLUIÇÃO)
    // ==========================================

    showReportModal(report) {
        this._ensureModals();
        this.currentReport = report;
        // Se houver etiquetas perdidas, destacar logo a Matriz ou Perdidas de forma inteligente
        this.reportActiveTab = 'matriz';
        this.reportLostTypeFilter = null;
        this.reportValidTypeFilter = null;
        this.reportValidOriginFilter = 'todas';

        this.renderReportModal();
        document.getElementById('auditoriaReportModal').classList.add('active');
    },

    closeReportModal() {
        const modal = document.getElementById('auditoriaReportModal');
        if (modal) modal.classList.remove('active');
    },

    setReportTab(tab) {
        this.reportActiveTab = tab;
        this.renderReportModal();
    },

    _formatDuration(startIso, endIso) {
        if (!startIso || !endIso) return null;
        const ms = new Date(endIso).getTime() - new Date(startIso).getTime();
        if (!Number.isFinite(ms) || ms < 1000) return '< 1 min';
        const mins = Math.floor(ms / 60000);
        const secs = Math.floor((ms % 60000) / 1000);
        if (mins === 0) return `${secs}s`;
        if (mins < 60) return `${mins} min ${secs}s`;
        const hrs = Math.floor(mins / 60);
        return `${hrs}h ${mins % 60}min`;
    },

    renderReportModal() {
        const r = this.currentReport;
        if (!r) return;

        const headerEl = document.getElementById('auditoriaReportModalHeader');
        const kpisEl = document.getElementById('auditoriaReportModalKpis');
        const tabsEl = document.getElementById('auditoriaReportModalTabs');
        const bodyEl = document.getElementById('auditoriaReportModalBody');
        if (!headerEl || !kpisEl || !tabsEl || !bodyEl) return;

        const diff = Number(r.divergence_value) || 0;
        const sign = diff > 0.009 ? '+' : '';
        let statusPill = `<span style="padding: 0.28rem 0.75rem; border-radius: 999px; background: rgba(16, 185, 129, 0.16); border: 1px solid rgba(16, 185, 129, 0.4); color: #34d399; font-weight: 800; font-size: 0.8rem;">✅ COFRE CONFORME (SEM DIVERGÊNCIA)</span>`;
        let diffColor = 'var(--success, #10b981)';
        if (r.status_result === 'falta') {
            statusPill = `<span style="padding: 0.28rem 0.75rem; border-radius: 999px; background: rgba(239, 68, 68, 0.16); border: 1px solid rgba(239, 68, 68, 0.4); color: #f87171; font-weight: 800; font-size: 0.8rem;">🔴 DIVERGÊNCIA NEGATIVA (FALTA)</span>`;
            diffColor = 'var(--error, #ef4444)';
        } else if (r.status_result === 'sobra') {
            statusPill = `<span style="padding: 0.28rem 0.75rem; border-radius: 999px; background: rgba(59, 130, 246, 0.16); border: 1px solid rgba(59, 130, 246, 0.4); color: #60a5fa; font-weight: 800; font-size: 0.8rem;">🔵 DIVERGÊNCIA POSITIVA (SOBRA)</span>`;
            diffColor = '#60a5fa';
        }

        const duration = this._formatDuration(r.started_at, r.created_at);

        headerEl.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; flex-wrap: wrap; padding-bottom: 0.85rem; border-bottom: 1px solid var(--border-color);">
                <div>
                    <div style="display: flex; align-items: center; gap: 0.65rem; flex-wrap: wrap;">
                        <h2 style="margin: 0; font-size: 1.35rem;">🛡️ Relatório de Auditoria <span style="color: var(--primary-light); font-family: monospace;">#${app.escapeHtml(r.protocol || String(r.id))}</span></h2>
                        ${statusPill}
                        ${r.stock_synced ? `<span style="font-size: 0.74rem; padding: 0.2rem 0.55rem; border-radius: 6px; background: rgba(99, 102, 241, 0.18); color: var(--primary-light); font-weight: 700;">🔄 Estoque Sincronizado</span>` : ''}
                    </div>
                    <div style="font-size: 0.83rem; color: var(--text-secondary); margin-top: 0.4rem; display: flex; flex-wrap: wrap; gap: 0.85rem;">
                        <span>👤 <strong>Responsável:</strong> ${app.escapeHtml(r.responsible_name || '-')}</span>
                        <span>📅 <strong>Data/Hora:</strong> ${utils.formatDateTime(r.created_at)}</span>
                        ${duration ? `<span>⏱️ <strong>Duração:</strong> ${duration}</span>` : ''}
                        <span>🔐 <strong>Registrado por:</strong> ${app.escapeHtml(r.created_by_username || '-')}</span>
                    </div>
                    <div style="font-size: 0.78rem; color: var(--text-muted); margin-top: 0.2rem;">
                        🎯 <strong>Base do Previsto:</strong> ${app.escapeHtml(r.reference_label || 'Estoque Ativo do Cofre')}
                    </div>
                </div>
                <div style="display: flex; gap: 0.45rem; flex-wrap: wrap; align-items: center;">
                    <button type="button" class="btn btn-secondary btn-sm no-cooldown" onclick="auditoria.printCurrentReport()" title="Imprimir ou Salvar como PDF">🖨️ Imprimir / PDF</button>
                    <button type="button" class="btn btn-secondary btn-sm no-cooldown" onclick="auditoria.copyCurrentReportSummary()" title="Copiar resumo executivo">📋 Copiar Resumo</button>
                    <button type="button" class="btn btn-secondary btn-sm no-cooldown" onclick="auditoria.exportCurrentReportCsv()" title="Baixar planilha detalhada CSV">📥 Exportar CSV</button>
                    <button type="button" class="btn btn-secondary btn-sm no-cooldown" onclick="auditoria.closeReportModal()" style="padding: 0.4rem 0.75rem;">✕ Fechar</button>
                </div>
            </div>
        `;

        const validList = Array.isArray(r.valid_labels) ? r.valid_labels : [];
        const lostList = Array.isArray(r.lost_labels) ? r.lost_labels : [];
        const unlabList = Array.isArray(r.unlabeled_items) ? r.unlabeled_items : [];
        const accuracyPct = r.expected_value > 0
            ? Math.round((r.physical_total_value / r.expected_value) * 1000) / 10
            : 100;

        kpisEl.innerHTML = `
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 0.75rem;">
                <div style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-left: 4px solid var(--primary); border-radius: 10px; padding: 0.75rem 0.9rem;">
                    <div style="font-size: 0.72rem; color: var(--text-muted); font-weight: 700; text-transform: uppercase;">Valor Previsto</div>
                    <div style="font-size: 1.3rem; font-weight: 800; color: var(--text-primary); margin-top: 0.15rem;">${utils.formatCurrency(r.expected_value)}</div>
                    <div style="font-size: 0.74rem; color: var(--text-secondary); margin-top: 0.15rem;">${r.expected_labels_count || 0} etiquetas previstas (${utils.formatCurrency(r.expected_labels_value)})</div>
                </div>
                <div style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-left: 4px solid #10b981; border-radius: 10px; padding: 0.75rem 0.9rem;">
                    <div style="font-size: 0.72rem; color: var(--text-muted); font-weight: 700; text-transform: uppercase;">Valores Lidos (Etiquetas)</div>
                    <div style="font-size: 1.3rem; font-weight: 800; color: #34d399; margin-top: 0.15rem;">${utils.formatCurrency(r.scanned_valid_value)}</div>
                    <div style="font-size: 0.74rem; color: var(--text-secondary); margin-top: 0.15rem;">${r.scanned_valid_count || 0} etiquetas válidas na auditoria</div>
                </div>
                <div style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-left: 4px solid #f59e0b; border-radius: 10px; padding: 0.75rem 0.9rem;">
                    <div style="font-size: 0.72rem; color: var(--text-muted); font-weight: 700; text-transform: uppercase;">Valores Sem Etiqueta</div>
                    <div style="font-size: 1.3rem; font-weight: 800; color: #fbbf24; margin-top: 0.15rem;">${utils.formatCurrency(r.unlabeled_value)}</div>
                    <div style="font-size: 0.74rem; color: var(--text-secondary); margin-top: 0.15rem;">${r.unlabeled_total_units || 0} un. em ${unlabList.length} tipo(s)</div>
                </div>
                <div style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-left: 4px solid #8b5cf6; border-radius: 10px; padding: 0.75rem 0.9rem;">
                    <div style="font-size: 0.72rem; color: var(--text-muted); font-weight: 700; text-transform: uppercase;">Total Físico no Cofre</div>
                    <div style="font-size: 1.3rem; font-weight: 800; color: var(--text-primary); margin-top: 0.15rem;">${utils.formatCurrency(r.physical_total_value)}</div>
                    <div style="font-size: 0.74rem; color: var(--text-secondary); margin-top: 0.15rem;">Acurácia: ${accuracyPct.toLocaleString('pt-BR')}% • Perdidas: <strong style="color: ${lostList.length > 0 ? 'var(--error)' : 'inherit'};">${lostList.length}</strong></div>
                </div>
                <div style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-left: 4px solid ${diffColor}; border-radius: 10px; padding: 0.75rem 0.9rem;">
                    <div style="font-size: 0.72rem; color: var(--text-muted); font-weight: 700; text-transform: uppercase;">Divergência Final</div>
                    <div style="font-size: 1.3rem; font-weight: 800; color: ${diffColor}; margin-top: 0.15rem;">${sign}${utils.formatCurrency(diff)}</div>
                    <div style="font-size: 0.74rem; color: var(--text-secondary); margin-top: 0.15rem;">Só etiquetas: ${(r.labels_only_divergence_value > 0 ? '+' : '')}${utils.formatCurrency(r.labels_only_divergence_value)}</div>
                </div>
            </div>
        `;

        tabsEl.innerHTML = `
            <button type="button" class="aud-report-tab no-cooldown ${this.reportActiveTab === 'matriz' ? 'active' : ''}" onclick="auditoria.setReportTab('matriz')">
                📊 Matriz por Tipo & Diagnóstico
            </button>
            <button type="button" class="aud-report-tab no-cooldown ${this.reportActiveTab === 'perdidas' ? 'active' : ''}" onclick="auditoria.setReportTab('perdidas')">
                🚨 Etiquetas que se Perderam (${lostList.length})
            </button>
            <button type="button" class="aud-report-tab no-cooldown ${this.reportActiveTab === 'validas' ? 'active' : ''}" onclick="auditoria.setReportTab('validas')">
                ✅ Etiquetas Válidas na Auditoria (${validList.length})
            </button>
            <button type="button" class="aud-report-tab no-cooldown ${this.reportActiveTab === 'sem_etiqueta' ? 'active' : ''}" onclick="auditoria.setReportTab('sem_etiqueta')">
                💵 Valores Sem Etiqueta (${unlabList.length})
            </button>
        `;

        if (this.reportActiveTab === 'matriz') {
            bodyEl.innerHTML = this._buildReportMatrixTabHtml(r, validList, lostList, unlabList);
        } else if (this.reportActiveTab === 'perdidas') {
            bodyEl.innerHTML = this._buildReportLostTabHtml(r, lostList);
        } else if (this.reportActiveTab === 'validas') {
            bodyEl.innerHTML = this._buildReportValidTabHtml(r, validList);
        } else {
            bodyEl.innerHTML = this._buildReportUnlabeledTabHtml(r, unlabList);
        }
    },

    _buildReportMatrixTabHtml(r, validList, lostList, unlabList) {
        const tb = r.type_breakdown || {};
        let rowsHtml = '';

        for (const t of this.ORDERED_TYPES) {
            const cfg = this.TYPE_CONFIG[t];
            const row = tb[t] || {
                expected_qty: 0, expected_value: 0,
                valid_scanned_qty: 0, valid_scanned_value: 0,
                lost_qty: 0, lost_value: 0,
                unlabeled_pacote_qty: 0, unlabeled_pacote_value: 0,
                physical_total_qty: 0, physical_total_value: 0,
                divergence_qty: 0, divergence_value: 0
            };

            const dVal = Number(row.divergence_value) || 0;
            const dSign = dVal > 0.009 ? '+' : '';
            const dColor = Math.abs(dVal) < 0.01 ? 'var(--success, #10b981)' : (dVal < 0 ? 'var(--error, #ef4444)' : '#60a5fa');

            rowsHtml += `
                <tr>
                    <td>
                        <span style="display: inline-block; width: 10px; height: 10px; border-radius: 50%; background: ${cfg.color}; margin-right: 0.45rem;"></span>
                        <strong style="color: ${cfg.textColor};">${cfg.label}</strong>
                        <span style="font-size: 0.73rem; color: var(--text-muted); margin-left: 0.25rem;">(R$ ${cfg.unitValue})</span>
                    </td>
                    <td style="text-align: center;">
                        <strong>${row.expected_qty}</strong>
                        <div style="font-size: 0.74rem; color: var(--text-muted);">${utils.formatCurrency(row.expected_value)}</div>
                    </td>
                    <td style="text-align: center;">
                        <strong style="color: #34d399;">${row.valid_scanned_qty}</strong>
                        <div style="font-size: 0.74rem; color: var(--text-muted);">${utils.formatCurrency(row.valid_scanned_value)}</div>
                    </td>
                    <td style="text-align: center;">
                        <strong style="color: ${row.lost_qty > 0 ? 'var(--error, #ef4444)' : 'var(--text-muted)'};">${row.lost_qty}</strong>
                        <div style="font-size: 0.74rem; color: var(--text-muted);">${utils.formatCurrency(row.lost_value)}</div>
                    </td>
                    <td style="text-align: center;">
                        <strong style="color: ${row.unlabeled_pacote_qty > 0 ? '#fbbf24' : 'var(--text-muted)'};">${row.unlabeled_pacote_qty}</strong>
                        <div style="font-size: 0.74rem; color: var(--text-muted);">${utils.formatCurrency(row.unlabeled_pacote_value)}</div>
                    </td>
                    <td style="text-align: center;">
                        <strong>${row.physical_total_qty}</strong>
                        <div style="font-size: 0.74rem; color: var(--text-muted);">${utils.formatCurrency(row.physical_total_value)}</div>
                    </td>
                    <td style="text-align: right; font-weight: 800; color: ${dColor}; white-space: nowrap;">
                        ${dSign}${utils.formatCurrency(dVal)}
                        <div style="font-size: 0.72rem; font-weight: 600;">(${row.divergence_qty > 0 ? '+' : ''}${row.divergence_qty} pct)</div>
                    </td>
                </tr>
            `;
        }

        const looseVal = Number(r.unlabeled_loose_value) || 0;
        const looseUnits = Number(r.unlabeled_loose_units) || 0;
        if (looseVal > 0 || (Number(r.additional_expected_value) || 0) > 0) {
            const addExp = Number(r.additional_expected_value) || 0;
            const looseDiff = Math.round((looseVal - addExp) * 100) / 100;
            const lColor = Math.abs(looseDiff) < 0.01 ? 'var(--success)' : (looseDiff < 0 ? 'var(--error)' : '#60a5fa');
            rowsHtml += `
                <tr style="background: rgba(245, 158, 11, 0.05);">
                    <td><strong>💵 Cédulas / Moedas / Avulsos Sem Etiqueta</strong></td>
                    <td style="text-align: center;">${addExp > 0 ? utils.formatCurrency(addExp) : '-'}</td>
                    <td style="text-align: center;">-</td>
                    <td style="text-align: center;">-</td>
                    <td style="text-align: center;"><strong style="color: #fbbf24;">${looseUnits} un.</strong><div style="font-size: 0.74rem; color: var(--text-muted);">${utils.formatCurrency(looseVal)}</div></td>
                    <td style="text-align: center;"><strong>${utils.formatCurrency(looseVal)}</strong></td>
                    <td style="text-align: right; font-weight: 800; color: ${lColor};">${looseDiff > 0 ? '+' : ''}${utils.formatCurrency(looseDiff)}</td>
                </tr>
            `;
        }

        // Diagnóstico executivo automático
        const diagItems = [];
        const expCount = Number(r.expected_labels_count) || 0;
        const foundFromCofre = Number(r.scanned_in_cofre_count) || 0;
        const integrityPct = expCount > 0 ? Math.round((foundFromCofre / expCount) * 1000) / 10 : 100;

        diagItems.push(`<li><strong>Integridade das Etiquetas do Cofre:</strong> Das <strong>${expCount}</strong> etiqueta(s) previstas no cofre (${utils.formatCurrency(r.expected_labels_value)}), <strong>${foundFromCofre}</strong> foram localizadas com etiqueta intacta (<strong>${integrityPct.toLocaleString('pt-BR')}%</strong>) e <strong>${lostList.length}</strong> etiqueta(s) se perderam / não foram localizadas (${utils.formatCurrency(r.lost_labels_value)}).</li>`);

        if ((r.scanned_recovered_count || 0) > 0 || (r.scanned_from_street_count || 0) > 0) {
            const parts = [];
            if (r.scanned_recovered_count > 0) parts.push(`<strong>${r.scanned_recovered_count}</strong> constava(m) como consumida(s)/inativa(s) (${utils.formatCurrency(r.scanned_recovered_value)})`);
            if (r.scanned_from_street_count > 0) parts.push(`<strong>${r.scanned_from_street_count}</strong> constava(m) vinculada(s) a montagem na rua (${utils.formatCurrency(r.scanned_from_street_value)})`);
            diagItems.push(`<li><strong>Etiquetas Reencontradas no Cofre:</strong> Foram bipadas fisicamente no cofre ${parts.join(' e ')}, todas contabilizadas como etiquetas válidas na auditoria.</li>`);
        }

        if (r.unlabeled_value > 0) {
            diagItems.push(`<li><strong>Compensação Sem Etiqueta:</strong> Foram apurados <strong>${utils.formatCurrency(r.unlabeled_value)}</strong> em valores sem etiqueta (${r.unlabeled_packages_value > 0 ? `${utils.formatCurrency(r.unlabeled_packages_value)} em pacotes sem etiqueta` : ''}${r.unlabeled_packages_value > 0 && r.unlabeled_loose_value > 0 ? ' + ' : ''}${r.unlabeled_loose_value > 0 ? `${utils.formatCurrency(r.unlabeled_loose_value)} em cédulas/moedas soltas` : ''}).</li>`);
        }

        const streetCtx = r.street_context || {};
        if (streetCtx.mounted_labels_count > 0) {
            diagItems.push(`<li><strong>Numerário em Rua no Momento da Auditoria:</strong> Havia <strong>${streetCtx.mounted_labels_count}</strong> etiqueta(s) (${utils.formatCurrency(streetCtx.mounted_labels_value)}) alocadas em <strong>${streetCtx.active_events_count || 0}</strong> evento(s) em montagem fora do cofre.</li>`);
        }

        const notesHtml = r.notes
            ? `<div style="margin-top: 0.85rem; padding: 0.75rem 1rem; background: var(--bg-tertiary); border: 1px solid var(--border-color); border-left: 3px solid var(--primary); border-radius: 8px; font-size: 0.84rem;"><strong>📝 Observações Registradas:</strong> ${app.escapeHtml(r.notes)}</div>`
            : '';

        return `
            <div style="overflow-x: auto; border: 1px solid var(--border-color); border-radius: 10px; margin-bottom: 1rem;">
                <table style="width: 100%; margin: 0; font-size: 0.85rem;">
                    <thead>
                        <tr style="background: var(--bg-secondary);">
                            <th style="padding: 0.6rem 0.75rem;">Tipo</th>
                            <th style="padding: 0.6rem 0.55rem; text-align: center;">Previsto Cofre</th>
                            <th style="padding: 0.6rem 0.55rem; text-align: center;">Etiquetas Válidas</th>
                            <th style="padding: 0.6rem 0.55rem; text-align: center;">Etiquetas Perdidas</th>
                            <th style="padding: 0.6rem 0.55rem; text-align: center;">Sem Etiqueta</th>
                            <th style="padding: 0.6rem 0.55rem; text-align: center;">Total Físico</th>
                            <th style="padding: 0.6rem 0.75rem; text-align: right;">Divergência</th>
                        </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                </table>
            </div>

            <div style="background: var(--bg-secondary); border: 1px solid var(--border-color); border-radius: 10px; padding: 0.95rem 1.15rem;">
                <div style="font-size: 0.85rem; font-weight: 700; color: var(--primary-light); text-transform: uppercase; margin-bottom: 0.45rem;">📌 Diagnóstico Automático da Auditoria</div>
                <ul style="margin: 0; padding-left: 1.25rem; font-size: 0.84rem; color: var(--text-secondary); display: flex; flex-direction: column; gap: 0.35rem;">
                    ${diagItems.join('')}
                </ul>
                ${notesHtml}
            </div>
        `;
    },

    _buildReportLostTabHtml(r, lostList) {
        if (lostList.length === 0) {
            return `<div style="text-align: center; padding: 2.5rem 1rem; color: var(--success, #10b981); font-weight: 700; font-size: 0.95rem;">✅ Nenhuma etiqueta perdida! Todas as etiquetas previstas no cofre foram localizadas na auditoria.</div>`;
        }

        const filterPills = [`<button type="button" class="btn btn-sm no-cooldown ${!this.reportLostTypeFilter ? 'btn-primary' : 'btn-secondary'}" style="padding: 0.25rem 0.65rem; font-size: 0.76rem;" onclick="auditoria.reportLostTypeFilter=null; auditoria.renderReportModal();">Todos (${lostList.length})</button>`];
        for (const t of this.ORDERED_TYPES) {
            const count = lostList.filter(x => x.note_type === t).length;
            if (count === 0) continue;
            const cfg = this.TYPE_CONFIG[t];
            const active = this.reportLostTypeFilter === t;
            filterPills.push(`<button type="button" class="btn btn-sm no-cooldown ${active ? 'btn-primary' : 'btn-secondary'}" style="padding: 0.25rem 0.65rem; font-size: 0.76rem; border-left: 3px solid ${cfg.color};" onclick="auditoria.reportLostTypeFilter='${t}'; auditoria.renderReportModal();">${cfg.label} (${count})</button>`);
        }

        const filtered = this.reportLostTypeFilter
            ? lostList.filter(x => x.note_type === this.reportLostTypeFilter)
            : lostList;

        const idsSummary = filtered.slice(0, 60).map(l => `#${l.id}`).join(', ') + (filtered.length > 60 ? '...' : '');

        const rows = filtered.map(l => {
            const cfg = this.TYPE_CONFIG[l.note_type] || { label: l.note_type, color: '#888', textColor: '#ccc', unitValue: l.value };
            const genDate = l.generation_datetime ? utils.formatDateTime(l.generation_datetime) : '-';
            return `
                <tr>
                    <td style="padding: 0.45rem 0.65rem; font-family: monospace; font-weight: 800; color: var(--error, #ef4444);">#${l.id}</td>
                    <td style="padding: 0.45rem 0.65rem; font-family: monospace; font-size: 0.8rem; color: var(--text-muted);">${app.escapeHtml(l.code)}</td>
                    <td style="padding: 0.45rem 0.65rem;"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${cfg.color};margin-right:0.35rem;"></span><strong style="color:${cfg.textColor};">${cfg.label}</strong></td>
                    <td style="padding: 0.45rem 0.65rem; font-size: 0.8rem; color: var(--text-secondary);">${app.escapeHtml(l.prev_status || 'aguardando')}${l.prev_event_name ? ` • ${app.escapeHtml(l.prev_event_name)}` : ''}</td>
                    <td style="padding: 0.45rem 0.65rem; font-size: 0.78rem; color: var(--text-muted);">${genDate}</td>
                    <td style="padding: 0.45rem 0.65rem; text-align: right; font-weight: 700;">${utils.formatCurrency(l.value || cfg.unitValue)}</td>
                </tr>
            `;
        }).join('');

        return `
            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.75rem;">
                <div style="display: flex; gap: 0.35rem; flex-wrap: wrap;">${filterPills.join('')}</div>
                <div style="font-size: 0.82rem; font-weight: 700; color: var(--error, #ef4444);">Total Perdido: ${filtered.length} etiqueta(s) (${utils.formatCurrency(filtered.reduce((a, b) => a + (Number(b.value) || 0), 0))})</div>
            </div>
            <div style="font-size: 0.78rem; color: var(--text-muted); background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 6px; padding: 0.45rem 0.7rem; margin-bottom: 0.75rem; font-family: monospace;">
                IDs não encontrados: ${app.escapeHtml(idsSummary)}
            </div>
            <div style="border: 1px solid var(--border-color); border-radius: 8px; overflow-x: auto;">
                <table style="width: 100%; margin: 0; font-size: 0.84rem;">
                    <thead>
                        <tr style="background: var(--bg-secondary);">
                            <th style="padding: 0.5rem 0.65rem;">ID</th>
                            <th style="padding: 0.5rem 0.65rem;">Código QR</th>
                            <th style="padding: 0.5rem 0.65rem;">Tipo</th>
                            <th style="padding: 0.5rem 0.65rem;">Status Anterior / Último Evento</th>
                            <th style="padding: 0.5rem 0.65rem;">Data Geração</th>
                            <th style="padding: 0.5rem 0.65rem; text-align: right;">Valor</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
        `;
    },

    _buildReportValidTabHtml(r, validList) {
        if (validList.length === 0) {
            return `<div style="text-align: center; padding: 2.5rem 1rem; color: var(--text-muted);">Nenhuma etiqueta foi bipada nesta auditoria.</div>`;
        }

        const filterPills = [`<button type="button" class="btn btn-sm no-cooldown ${!this.reportValidTypeFilter ? 'btn-primary' : 'btn-secondary'}" style="padding: 0.25rem 0.65rem; font-size: 0.76rem;" onclick="auditoria.reportValidTypeFilter=null; auditoria.renderReportModal();">Todos (${validList.length})</button>`];
        for (const t of this.ORDERED_TYPES) {
            const count = validList.filter(x => x.note_type === t).length;
            if (count === 0) continue;
            const cfg = this.TYPE_CONFIG[t];
            const active = this.reportValidTypeFilter === t;
            filterPills.push(`<button type="button" class="btn btn-sm no-cooldown ${active ? 'btn-primary' : 'btn-secondary'}" style="padding: 0.25rem 0.65rem; font-size: 0.76rem; border-left: 3px solid ${cfg.color};" onclick="auditoria.reportValidTypeFilter='${t}'; auditoria.renderReportModal();">${cfg.label} (${count})</button>`);
        }

        const filtered = validList.filter(x => {
            if (this.reportValidTypeFilter && x.note_type !== this.reportValidTypeFilter) return false;
            if (this.reportValidOriginFilter !== 'todas' && x.origin_class !== this.reportValidOriginFilter) return false;
            return true;
        });

        const rows = filtered.map(l => {
            const cfg = this.TYPE_CONFIG[l.note_type] || { label: l.note_type, color: '#888', textColor: '#ccc', unitValue: l.value };
            let originBadge = `<span style="font-size: 0.72rem; padding: 0.12rem 0.45rem; border-radius: 4px; background: rgba(16, 185, 129, 0.15); color: #34d399; font-weight: 600;">✅ Prevista no Cofre</span>`;
            if (l.origin_class === 'montada_rua') {
                originBadge = `<span style="font-size: 0.72rem; padding: 0.12rem 0.45rem; border-radius: 4px; background: rgba(245, 158, 11, 0.16); color: #fbbf24; font-weight: 600;">⚠️ Constava Rua (${app.escapeHtml(l.prev_event_name || 'Evento')})</span>`;
            } else if (l.origin_class === 'recuperada') {
                originBadge = `<span style="font-size: 0.72rem; padding: 0.12rem 0.45rem; border-radius: 4px; background: rgba(59, 130, 246, 0.16); color: #60a5fa; font-weight: 600;">♻️ Revalidada (${app.escapeHtml(l.prev_status || 'consumida')})</span>`;
            }

            return `
                <tr>
                    <td style="padding: 0.45rem 0.65rem; font-family: monospace; font-weight: 700;">#${l.id}</td>
                    <td style="padding: 0.45rem 0.65rem; font-family: monospace; font-size: 0.8rem; color: var(--text-muted);">${app.escapeHtml(l.code)}</td>
                    <td style="padding: 0.45rem 0.65rem;"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${cfg.color};margin-right:0.35rem;"></span><strong style="color:${cfg.textColor};">${cfg.label}</strong></td>
                    <td style="padding: 0.45rem 0.65rem;">${originBadge}</td>
                    <td style="padding: 0.45rem 0.65rem; text-align: center; font-size: 0.8rem; color: var(--text-muted);">${app.escapeHtml(l.scanned_at || '-')}</td>
                    <td style="padding: 0.45rem 0.65rem; text-align: right; font-weight: 700;">${utils.formatCurrency(l.value || cfg.unitValue)}</td>
                </tr>
            `;
        }).join('');

        return `
            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.75rem;">
                <div style="display: flex; gap: 0.35rem; flex-wrap: wrap;">${filterPills.join('')}</div>
                <select class="form-control" style="width: auto; padding: 0.28rem 0.6rem; font-size: 0.78rem;" onchange="auditoria.reportValidOriginFilter=this.value; auditoria.renderReportModal();">
                    <option value="todas" ${this.reportValidOriginFilter === 'todas' ? 'selected' : ''}>Todas as Origens</option>
                    <option value="cofre" ${this.reportValidOriginFilter === 'cofre' ? 'selected' : ''}>Previstas no Cofre (${r.scanned_in_cofre_count || 0})</option>
                    <option value="recuperada" ${this.reportValidOriginFilter === 'recuperada' ? 'selected' : ''}>Revalidadas (${r.scanned_recovered_count || 0})</option>
                    <option value="montada_rua" ${this.reportValidOriginFilter === 'montada_rua' ? 'selected' : ''}>Constavam em Rua (${r.scanned_from_street_count || 0})</option>
                </select>
            </div>
            <div style="border: 1px solid var(--border-color); border-radius: 8px; overflow-x: auto;">
                <table style="width: 100%; margin: 0; font-size: 0.84rem;">
                    <thead>
                        <tr style="background: var(--bg-secondary);">
                            <th style="padding: 0.5rem 0.65rem;">ID</th>
                            <th style="padding: 0.5rem 0.65rem;">Código QR</th>
                            <th style="padding: 0.5rem 0.65rem;">Tipo</th>
                            <th style="padding: 0.5rem 0.65rem;">Classificação na Auditoria</th>
                            <th style="padding: 0.5rem 0.65rem; text-align: center;">Hora Leitura</th>
                            <th style="padding: 0.5rem 0.65rem; text-align: right;">Valor</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
        `;
    },

    _buildReportUnlabeledTabHtml(r, unlabList) {
        if (unlabList.length === 0) {
            return `<div style="text-align: center; padding: 2.5rem 1rem; color: var(--text-muted);">Nenhum valor sem etiqueta foi declarado nesta auditoria.</div>`;
        }

        const catNames = {
            pacote: '📦 Pacote / Bloco sem Etiqueta',
            cedula: '💵 Cédulas Soltas',
            moeda: '🪙 Moedas Soltas',
            outro: '✏️ Valor / Malote Avulso'
        };
        const totalUnlab = Number(r.unlabeled_value) || 0;

        const rows = unlabList.map(u => {
            const share = totalUnlab > 0 ? Math.round(((Number(u.subtotal) || 0) / totalUnlab) * 1000) / 10 : 0;
            return `
                <tr>
                    <td style="padding: 0.5rem 0.7rem; font-weight: 700;">${app.escapeHtml(u.label)}</td>
                    <td style="padding: 0.5rem 0.7rem; color: var(--text-secondary); font-size: 0.82rem;">${catNames[u.category] || 'Outro'}</td>
                    <td style="padding: 0.5rem 0.7rem; text-align: center; font-weight: 700;">${u.quantity}</td>
                    <td style="padding: 0.5rem 0.7rem; text-align: right;">${utils.formatCurrency(u.unit_value)}</td>
                    <td style="padding: 0.5rem 0.7rem; text-align: right; font-weight: 800; color: #fbbf24;">${utils.formatCurrency(u.subtotal)}</td>
                    <td style="padding: 0.5rem 0.7rem; text-align: right; font-size: 0.8rem; color: var(--text-muted);">${share.toLocaleString('pt-BR')}%</td>
                </tr>
            `;
        }).join('');

        return `
            <div style="border: 1px solid var(--border-color); border-radius: 8px; overflow-x: auto;">
                <table style="width: 100%; margin: 0; font-size: 0.85rem;">
                    <thead>
                        <tr style="background: var(--bg-secondary);">
                            <th style="padding: 0.55rem 0.7rem;">Tipo / Denominação Sem Etiqueta</th>
                            <th style="padding: 0.55rem 0.7rem;">Categoria</th>
                            <th style="padding: 0.55rem 0.7rem; text-align: center;">Quantidade</th>
                            <th style="padding: 0.55rem 0.7rem; text-align: right;">Valor Unitário</th>
                            <th style="padding: 0.55rem 0.7rem; text-align: right;">Subtotal</th>
                            <th style="padding: 0.55rem 0.7rem; text-align: right;">%</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                    <tfoot>
                        <tr style="background: var(--bg-secondary); font-weight: 800; border-top: 2px solid #f59e0b;">
                            <td colspan="2" style="padding: 0.6rem 0.7rem;">TOTAL SEM ETIQUETA</td>
                            <td style="padding: 0.6rem 0.7rem; text-align: center;">${r.unlabeled_total_units || 0}</td>
                            <td style="padding: 0.6rem 0.7rem;"></td>
                            <td style="padding: 0.6rem 0.7rem; text-align: right; color: #fbbf24;">${utils.formatCurrency(totalUnlab)}</td>
                            <td style="padding: 0.6rem 0.7rem; text-align: right;">100%</td>
                        </tr>
                    </tfoot>
                </table>
            </div>
        `;
    },

    // ==========================================
    // EXPORTAÇÕES DO RELATÓRIO (COPIAR, CSV, IMPRESSÃO / PDF)
    // ==========================================

    copyCurrentReportSummary() {
        const r = this.currentReport;
        if (!r) return;

        const diff = Number(r.divergence_value) || 0;
        const sign = diff > 0.009 ? '+' : '';
        const statusTxt = r.status_result === 'conforme'
            ? '✅ CONFORME (SEM DIVERGÊNCIA)'
            : (r.status_result === 'falta' ? '🔴 DIVERGÊNCIA NEGATIVA (FALTA)' : '🔵 DIVERGÊNCIA POSITIVA (SOBRA)');

        const lines = [
            `🛡️ *RELATÓRIO DE AUDITORIA DO COFRE — ${r.protocol || r.id}*`,
            `📅 Data/Hora: ${utils.formatDateTime(r.created_at)}`,
            `👤 Responsável: ${r.responsible_name || '-'}`,
            `📌 Status: ${statusTxt}`,
            `──────────────────────────`,
            `🏦 Valor Previsto: ${utils.formatCurrency(r.expected_value)}`,
            `🏷️ Valores Lidos (${r.scanned_valid_count || 0} etiquetas): ${utils.formatCurrency(r.scanned_valid_value)}`,
            `💵 Valores Sem Etiqueta: ${utils.formatCurrency(r.unlabeled_value)}`,
            `💰 *Total Físico no Cofre: ${utils.formatCurrency(r.physical_total_value)}*`,
            `⚖️ *Divergência: ${sign}${utils.formatCurrency(diff)}*`,
            `🚨 Etiquetas Perdidas: ${r.lost_labels_count || 0} (${utils.formatCurrency(r.lost_labels_value)})`
        ];

        const tb = r.type_breakdown || {};
        lines.push(`──────────────────────────`);
        lines.push(`📊 *Por Tipo (Físico vs Previsto):*`);
        for (const t of this.ORDERED_TYPES) {
            const row = tb[t];
            if (!row) continue;
            if (row.expected_qty === 0 && row.physical_total_qty === 0) continue;
            const dS = row.divergence_value > 0 ? '+' : '';
            lines.push(`• ${this.TYPE_CONFIG[t].label}: ${row.valid_scanned_qty} etq${row.unlabeled_pacote_qty > 0 ? ` + ${row.unlabeled_pacote_qty} s/etq` : ''} / Prev: ${row.expected_qty} ( Perdidas: ${row.lost_qty} | Dif: ${dS}${utils.formatCurrency(row.divergence_value)} )`);
        }

        if (Array.isArray(r.unlabeled_items) && r.unlabeled_items.length > 0) {
            lines.push(`──────────────────────────`);
            lines.push(`💵 *Valores Sem Etiqueta:*`);
            r.unlabeled_items.forEach(u => {
                lines.push(`• ${u.label}: ${u.quantity}x = ${utils.formatCurrency(u.subtotal)}`);
            });
        }

        if (Array.isArray(r.lost_labels) && r.lost_labels.length > 0) {
            const ids = r.lost_labels.slice(0, 40).map(l => `#${l.id}`).join(' ');
            lines.push(`──────────────────────────`);
            lines.push(`🚨 *IDs Perdidos:* ${ids}${r.lost_labels.length > 40 ? ' ...' : ''}`);
        }

        if (r.notes) {
            lines.push(`📝 Obs: ${r.notes}`);
        }

        utils.copyToClipboard(lines.join('\n'));
    },

    exportCurrentReportCsv() {
        const r = this.currentReport;
        if (!r) return;

        const escCsv = (val) => `"${String(val === null || val === undefined ? '' : val).replace(/"/g, '""')}"`;
        const rows = [];

        rows.push(['RELATORIO DE AUDITORIA DO COFRE', r.protocol || r.id]);
        rows.push(['Data/Hora', utils.formatDateTime(r.created_at)]);
        rows.push(['Responsavel', r.responsible_name || '']);
        rows.push(['Registrado por', r.created_by_username || '']);
        rows.push(['Base do Previsto', r.reference_label || '']);
        rows.push(['Valor Previsto (R$)', Number(r.expected_value || 0).toFixed(2).replace('.', ',')]);
        rows.push(['Valores Lidos Etiquetas (R$)', Number(r.scanned_valid_value || 0).toFixed(2).replace('.', ',')]);
        rows.push(['Valores Sem Etiqueta (R$)', Number(r.unlabeled_value || 0).toFixed(2).replace('.', ',')]);
        rows.push(['Total Fisico no Cofre (R$)', Number(r.physical_total_value || 0).toFixed(2).replace('.', ',')]);
        rows.push(['Divergencia Final (R$)', Number(r.divergence_value || 0).toFixed(2).replace('.', ',')]);
        rows.push(['Qtd Etiquetas Validas', r.scanned_valid_count || 0]);
        rows.push(['Qtd Etiquetas Perdidas', r.lost_labels_count || 0]);
        rows.push(['Observacoes', r.notes || '']);
        rows.push([]);

        rows.push(['=== MATRIZ POR TIPO ===']);
        rows.push(['Tipo', 'Previsto Qtd', 'Previsto R$', 'Etiquetas Validas Qtd', 'Etiquetas Validas R$', 'Perdidas Qtd', 'Perdidas R$', 'Sem Etiqueta Qtd', 'Sem Etiqueta R$', 'Total Fisico Qtd', 'Total Fisico R$', 'Divergencia R$']);
        const tb = r.type_breakdown || {};
        for (const t of this.ORDERED_TYPES) {
            const row = tb[t];
            if (!row) continue;
            rows.push([
                this.TYPE_CONFIG[t].label,
                row.expected_qty,
                Number(row.expected_value).toFixed(2).replace('.', ','),
                row.valid_scanned_qty,
                Number(row.valid_scanned_value).toFixed(2).replace('.', ','),
                row.lost_qty,
                Number(row.lost_value).toFixed(2).replace('.', ','),
                row.unlabeled_pacote_qty,
                Number(row.unlabeled_pacote_value).toFixed(2).replace('.', ','),
                row.physical_total_qty,
                Number(row.physical_total_value).toFixed(2).replace('.', ','),
                Number(row.divergence_value).toFixed(2).replace('.', ',')
            ]);
        }
        rows.push([]);

        rows.push(['=== VALORES SEM ETIQUETA ===']);
        rows.push(['Tipo / Denominacao', 'Categoria', 'Quantidade', 'Valor Unitario (R$)', 'Subtotal (R$)']);
        (r.unlabeled_items || []).forEach(u => {
            rows.push([
                u.label,
                u.category,
                u.quantity,
                Number(u.unit_value).toFixed(2).replace('.', ','),
                Number(u.subtotal).toFixed(2).replace('.', ',')
            ]);
        });
        rows.push([]);

        rows.push(['=== ETIQUETAS PERDIDAS ===']);
        rows.push(['ID', 'Codigo QR', 'Tipo', 'Status Anterior', 'Ultimo Evento', 'Data Geracao', 'Valor (R$)']);
        (r.lost_labels || []).forEach(l => {
            const cfg = this.TYPE_CONFIG[l.note_type];
            rows.push([
                l.id,
                l.code,
                cfg ? cfg.label : l.note_type,
                l.prev_status || '',
                l.prev_event_name || '',
                l.generation_datetime ? utils.formatDateTime(l.generation_datetime) : '',
                Number(l.value || 0).toFixed(2).replace('.', ',')
            ]);
        });
        rows.push([]);

        rows.push(['=== ETIQUETAS VALIDAS LIDAS ===']);
        rows.push(['ID', 'Codigo QR', 'Tipo', 'Classificacao', 'Hora Leitura', 'Valor (R$)']);
        (r.valid_labels || []).forEach(l => {
            const cfg = this.TYPE_CONFIG[l.note_type];
            rows.push([
                l.id,
                l.code,
                cfg ? cfg.label : l.note_type,
                l.origin_class,
                l.scanned_at || '',
                Number(l.value || 0).toFixed(2).replace('.', ',')
            ]);
        });

        const csvContent = '\uFEFF' + rows.map(rLine => rLine.map(escCsv).join(';')).join('\r\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `relatorio_auditoria_${(r.protocol || r.id).toLowerCase()}_${r.audit_date_brt || 'cofre'}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    },

    printCurrentReport() {
        const r = this.currentReport;
        if (!r) return;

        const diff = Number(r.divergence_value) || 0;
        const sign = diff > 0.009 ? '+' : '';
        const tb = r.type_breakdown || {};
        const validList = Array.isArray(r.valid_labels) ? r.valid_labels : [];
        const lostList = Array.isArray(r.lost_labels) ? r.lost_labels : [];
        const unlabList = Array.isArray(r.unlabeled_items) ? r.unlabeled_items : [];

        const matrixRows = this.ORDERED_TYPES.map(t => {
            const row = tb[t] || { expected_qty: 0, expected_value: 0, valid_scanned_qty: 0, valid_scanned_value: 0, lost_qty: 0, lost_value: 0, unlabeled_pacote_qty: 0, unlabeled_pacote_value: 0, physical_total_qty: 0, physical_total_value: 0, divergence_value: 0 };
            const d = Number(row.divergence_value) || 0;
            return `
                <tr>
                    <td><strong>${this.TYPE_CONFIG[t].label}</strong></td>
                    <td style="text-align:center;">${row.expected_qty} (${utils.formatCurrency(row.expected_value)})</td>
                    <td style="text-align:center;">${row.valid_scanned_qty} (${utils.formatCurrency(row.valid_scanned_value)})</td>
                    <td style="text-align:center;">${row.lost_qty} (${utils.formatCurrency(row.lost_value)})</td>
                    <td style="text-align:center;">${row.unlabeled_pacote_qty} (${utils.formatCurrency(row.unlabeled_pacote_value)})</td>
                    <td style="text-align:center;"><strong>${row.physical_total_qty} (${utils.formatCurrency(row.physical_total_value)})</strong></td>
                    <td style="text-align:right;"><strong>${d > 0 ? '+' : ''}${utils.formatCurrency(d)}</strong></td>
                </tr>
            `;
        }).join('');

        const unlabRows = unlabList.length > 0
            ? unlabList.map(u => `<tr><td>${app.escapeHtml(u.label)}</td><td style="text-align:center;">${u.quantity}</td><td style="text-align:right;">${utils.formatCurrency(u.unit_value)}</td><td style="text-align:right;"><strong>${utils.formatCurrency(u.subtotal)}</strong></td></tr>`).join('')
            : `<tr><td colspan="4" style="text-align:center;color:#666;">Nenhum valor sem etiqueta informado.</td></tr>`;

        const lostSummaryByType = this.ORDERED_TYPES.map(t => {
            const items = lostList.filter(x => x.note_type === t);
            if (items.length === 0) return '';
            return `<div style="margin-bottom:6px;"><strong>${this.TYPE_CONFIG[t].label} (${items.length}):</strong> ${items.map(x => `#${x.id}`).join(', ')}</div>`;
        }).filter(Boolean).join('') || '<div>Nenhuma etiqueta perdida.</div>';

        const validSummaryByType = this.ORDERED_TYPES.map(t => {
            const items = validList.filter(x => x.note_type === t);
            if (items.length === 0) return '';
            return `<div style="margin-bottom:6px;"><strong>${this.TYPE_CONFIG[t].label} (${items.length}):</strong> ${items.map(x => `#${x.id}`).join(', ')}</div>`;
        }).filter(Boolean).join('') || '<div>Nenhuma etiqueta lida.</div>';

        const win = window.open('', '_blank', 'width=980,height=760');
        if (!win) {
            alert('Permita pop-ups no navegador para abrir a visualização de impressão.');
            return;
        }

        win.document.write(`<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<title>Relatório de Auditoria ${app.escapeHtml(r.protocol || String(r.id))}</title>
<style>
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #111; margin: 24px; font-size: 12px; line-height: 1.45; }
  h1 { font-size: 18px; margin: 0 0 4px 0; }
  h2 { font-size: 13px; text-transform: uppercase; border-bottom: 1px solid #ccc; padding-bottom: 4px; margin: 18px 0 8px 0; color: #222; }
  .meta { font-size: 12px; color: #444; margin-bottom: 14px; }
  .kpis { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-bottom: 16px; }
  .kpi { border: 1px solid #ccc; border-radius: 6px; padding: 8px 10px; background: #fafafa; }
  .kpi-title { font-size: 10px; text-transform: uppercase; color: #666; font-weight: 700; }
  .kpi-val { font-size: 15px; font-weight: 800; margin-top: 3px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
  th, td { border: 1px solid #d0d0d0; padding: 6px 8px; text-align: left; font-size: 11.5px; }
  th { background: #f0f0f0; font-weight: 700; }
  .box { border: 1px solid #d0d0d0; border-radius: 6px; padding: 8px 10px; background: #fcfcfc; font-size: 11px; word-break: break-word; }
  .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 42px; text-align: center; }
  .sig-line { border-top: 1px solid #333; padding-top: 6px; font-weight: 600; }
  @media print { body { margin: 10px; } }
</style>
</head>
<body>
  <h1>RELATÓRIO DE AUDITORIA FÍSICA DO COFRE — ${app.escapeHtml(r.protocol || String(r.id))}</h1>
  <div class="meta">
    <strong>Responsável pela Auditoria:</strong> ${app.escapeHtml(r.responsible_name || '-')} &nbsp;|&nbsp;
    <strong>Data/Hora:</strong> ${utils.formatDateTime(r.created_at)} &nbsp;|&nbsp;
    <strong>Registrado por:</strong> ${app.escapeHtml(r.created_by_username || '-')}<br>
    <strong>Base do Valor Previsto:</strong> ${app.escapeHtml(r.reference_label || 'Estoque Ativo do Cofre')}
  </div>

  <div class="kpis">
    <div class="kpi"><div class="kpi-title">Valor Previsto</div><div class="kpi-val">${utils.formatCurrency(r.expected_value)}</div></div>
    <div class="kpi"><div class="kpi-title">Valores Lidos (${r.scanned_valid_count || 0})</div><div class="kpi-val">${utils.formatCurrency(r.scanned_valid_value)}</div></div>
    <div class="kpi"><div class="kpi-title">Sem Etiqueta</div><div class="kpi-val">${utils.formatCurrency(r.unlabeled_value)}</div></div>
    <div class="kpi"><div class="kpi-title">Total Físico Cofre</div><div class="kpi-val">${utils.formatCurrency(r.physical_total_value)}</div></div>
    <div class="kpi"><div class="kpi-title">Divergência</div><div class="kpi-val">${sign}${utils.formatCurrency(diff)}</div></div>
  </div>

  <h2>1. Matriz Comparativa por Tipo</h2>
  <table>
    <thead>
      <tr>
        <th>Tipo</th>
        <th style="text-align:center;">Previsto Cofre</th>
        <th style="text-align:center;">Etiquetas Válidas</th>
        <th style="text-align:center;">Etiquetas Perdidas</th>
        <th style="text-align:center;">Pacotes s/ Etiqueta</th>
        <th style="text-align:center;">Total Físico</th>
        <th style="text-align:right;">Divergência</th>
      </tr>
    </thead>
    <tbody>${matrixRows}</tbody>
  </table>

  <h2>2. Valores Sem Etiqueta Informados</h2>
  <table>
    <thead>
      <tr><th>Tipo / Denominação</th><th style="text-align:center;">Quantidade</th><th style="text-align:right;">Valor Unitário</th><th style="text-align:right;">Subtotal</th></tr>
    </thead>
    <tbody>${unlabRows}</tbody>
  </table>

  <h2>3. Etiquetas que se Perderam (${lostList.length} — ${utils.formatCurrency(r.lost_labels_value)})</h2>
  <div class="box">${lostSummaryByType}</div>

  <h2>4. Etiquetas Válidas na Auditoria (${validList.length} — ${utils.formatCurrency(r.scanned_valid_value)})</h2>
  <div class="box">${validSummaryByType}</div>

  ${r.notes ? `<h2>5. Observações</h2><div class="box">${app.escapeHtml(r.notes)}</div>` : ''}

  <div class="signatures">
    <div class="sig-line">${app.escapeHtml(r.responsible_name || 'Responsável pela Auditoria')}<br><small>Responsável pela Auditoria</small></div>
    <div class="sig-line">Conferência / Tesouraria LM Core<br><small>Visto da Diretoria</small></div>
  </div>
  <script>window.onload = function(){ window.print(); };<\/script>
</body>
</html>`);
        win.document.close();
    }
};

window.auditoria = auditoria;
