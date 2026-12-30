// Override alert/confirm nativos para remover "etiqueta-lm-core.web.app diz:"
(function() {
    const _nativeAlert = window.alert;
    const _nativeConfirm = window.confirm;

    function createModal(message, isConfirm) {
        return new Promise(resolve => {
            const overlay = document.createElement('div');
            overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:99999;display:flex;align-items:center;justify-content:center;';
            
            const modal = document.createElement('div');
            modal.style.cssText = 'background:var(--bg-card,#fff);border-radius:12px;padding:1.5rem;max-width:420px;width:90%;box-shadow:0 10px 40px rgba(0,0,0,0.3);color:var(--text-primary,#333);font-family:inherit;';
            
            const msg = document.createElement('div');
            msg.style.cssText = 'font-size:0.95rem;line-height:1.5;margin-bottom:1.2rem;white-space:pre-wrap;word-break:break-word;';
            msg.textContent = message;
            modal.appendChild(msg);
            
            const btnRow = document.createElement('div');
            btnRow.style.cssText = 'display:flex;justify-content:flex-end;gap:0.5rem;';
            
            if (isConfirm) {
                const cancelBtn = document.createElement('button');
                cancelBtn.textContent = 'Cancelar';
                cancelBtn.style.cssText = 'padding:0.5rem 1.2rem;border-radius:6px;border:1px solid var(--border-color,#ccc);background:var(--bg-surface,#f5f5f5);color:var(--text-primary,#333);cursor:pointer;font-size:0.9rem;';
                cancelBtn.onclick = () => { document.body.removeChild(overlay); resolve(false); };
                btnRow.appendChild(cancelBtn);
            }
            
            const okBtn = document.createElement('button');
            okBtn.textContent = 'OK';
            okBtn.style.cssText = 'padding:0.5rem 1.2rem;border-radius:6px;border:none;background:var(--primary,#3b82f6);color:#fff;cursor:pointer;font-size:0.9rem;font-weight:600;';
            okBtn.onclick = () => { document.body.removeChild(overlay); resolve(true); };
            btnRow.appendChild(okBtn);
            
            modal.appendChild(btnRow);
            overlay.appendChild(modal);
            document.body.appendChild(overlay);
            
            okBtn.focus();
            overlay.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') { okBtn.click(); }
                if (e.key === 'Escape' && isConfirm) { document.body.removeChild(overlay); resolve(false); }
                if (e.key === 'Escape' && !isConfirm) { okBtn.click(); }
            });
        });
    }

    window.alert = function(msg) {
        createModal(msg, false);
    };

    window.confirm = function(msg) {
        // confirm precisa ser síncrono, mas não é possível com modal custom
        // Mantém o nativo para confirm pois precisa retornar boolean síncronamente
        return _nativeConfirm(msg);
    };
})();

// Gerenciador de estado da aplicação
const app = {
    token: null,
    user: null,

    // === Inatividade ===
    INACTIVITY_TIMEOUT: 2 * 60 * 60 * 1000, // 2 horas
    COUNTDOWN_SECONDS: 30,
    _inactivityTimer: null,
    _countdownTimer: null,
    _countdownValue: 30,

    resetInactivityTimer() {
        const modal = document.getElementById('inactivityModal');
        if (modal) modal.style.display = 'none';

        if (this._countdownTimer) {
            clearInterval(this._countdownTimer);
            this._countdownTimer = null;
        }

        if (this._inactivityTimer) clearTimeout(this._inactivityTimer);
        this._inactivityTimer = setTimeout(() => this._showInactivityWarning(), this.INACTIVITY_TIMEOUT);
    },

    _showInactivityWarning() {
        const modal = document.getElementById('inactivityModal');
        const countdown = document.getElementById('inactivityCountdown');
        if (!modal || !countdown) { this.logout(); return; }

        this._countdownValue = this.COUNTDOWN_SECONDS;
        countdown.textContent = this._countdownValue;
        modal.style.display = 'flex';

        this._countdownTimer = setInterval(() => {
            this._countdownValue--;
            countdown.textContent = this._countdownValue;
            if (this._countdownValue <= 0) {
                clearInterval(this._countdownTimer);
                this._countdownTimer = null;
                modal.style.display = 'none';
                this.logout();
            }
        }, 1000);
    },

    startInactivityWatcher() {
        const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'];
        if (this._inactivityEvents) {
            this._inactivityEvents.events.forEach(ev =>
                document.removeEventListener(ev, this._inactivityEvents.handler, { passive: true }));
        }
        let lastActivity = 0;
        const handler = () => {
            const now = Date.now();
            if (now - lastActivity < 5000) return; // Throttle: máx 1x a cada 5s
            lastActivity = now;
            if (this.token) this.resetInactivityTimer();
        };
        events.forEach(ev => document.addEventListener(ev, handler, { passive: true }));
        this._inactivityEvents = { handler, events };
        this.resetInactivityTimer();
    },

    stopInactivityWatcher() {
        if (this._inactivityTimer) { clearTimeout(this._inactivityTimer); this._inactivityTimer = null; }
        if (this._countdownTimer) { clearInterval(this._countdownTimer); this._countdownTimer = null; }
        const modal = document.getElementById('inactivityModal');
        if (modal) modal.style.display = 'none';
    },
    // === Fim Inatividade ===

    // === Loading Overlay ===
    showLoading(msg) {
        let overlay = document.getElementById('appLoadingOverlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'appLoadingOverlay';
            overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:99999;';
            overlay.innerHTML = '<div style="background:var(--bg-card,#222);padding:1.5rem 2rem;border-radius:10px;text-align:center;color:#fff;font-size:1rem;box-shadow:0 4px 20px rgba(0,0,0,0.4);"><div style="margin-bottom:0.5rem;">⏳</div><span id="appLoadingMsg">' + (msg || 'Carregando...') + '</span></div>';
            document.body.appendChild(overlay);
        } else {
            const msgEl = document.getElementById('appLoadingMsg');
            if (msgEl) msgEl.textContent = msg || 'Carregando...';
            overlay.style.display = 'flex';
        }
    },

    hideLoading() {
        const overlay = document.getElementById('appLoadingOverlay');
        if (overlay) overlay.style.display = 'none';
    },
    // === Fim Loading ===

    // === Alerta Blocagem (a cada 1h) ===
    BLOCAGEM_CHECK_INTERVAL: 60 * 60 * 1000, // 1 hora
    _blocagemTimer: null,

    startBlocagemAlert() {
        this.stopBlocagemAlert();
        // Primeira verificação após 5 segundos (dar tempo de carregar)
        setTimeout(() => this.checkBlocagem(), 5000);
        // Repetir a cada 2h (reduzido para economizar leituras)
        this._blocagemTimer = setInterval(() => {
            if (document.hidden) return; // Não verificar em aba background
            this.checkBlocagem();
        }, 2 * 60 * 60 * 1000);
    },

    stopBlocagemAlert() {
        if (this._blocagemTimer) {
            clearInterval(this._blocagemTimer);
            this._blocagemTimer = null;
        }
    },

    async checkBlocagem() {
        try {
            const now = new Date();
            const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

            // Buscar status universal (previsão e contagem)
            const statusResponse = await this.apiRequest('/api/blocagem/status?month=' + currentMonth);
            if (!statusResponse.ok) return;
            const data = await statusResponse.json();
            
            const previsao = data.previsao || {};
            const sistemaCounts = data.sistema || {};
            const montadaCounts = data.montada || {};
            const cofreCounts = data.cofre || null;

            const tipos = [
                { key: 'tipo_2',     type: '2',     label: 'Tipo 2',  color: '#3498db' },
                { key: 'tipo_5',     type: '5',     label: 'Tipo 5',  color: '#9b59b6' },
                { key: 'tipo_10',    type: '10',    label: 'Tipo 10', color: '#722f37' },
                { key: 'tipo_bloco', type: 'bloco', label: 'Bloco',   color: '#e67e22' },
                { key: 'tipo_moedas',type: 'moedas',label: 'Moedas',  color: '#f1c40f' },
                { key: 'tipo_moedas_miudas',type: 'moedas_miudas',label: 'Moedas Miúdas', color: '#2ecc71' }
            ];

            const alertas = [];
            for (const t of tipos) {
                const previsto = parseInt(previsao[t.key], 10) || 0;
                if (previsto === 0) continue;
                
                const cofre = (cofreCounts && cofreCounts[t.key] !== undefined)
                    ? (Number(cofreCounts[t.key]) || 0)
                    : Math.max(0, (Number(sistemaCounts[t.key]) || 0) - (Number(montadaCounts[t.key]) || 0));
                
                if (cofre < previsto) {
                    alertas.push({ label: t.label, color: t.color, cofre, previsto, faltam: previsto - cofre });
                }
            }

            if (alertas.length > 0) {
                this.showBlocagemAlert(alertas, currentMonth);
            }
        } catch (error) {
            console.error('Erro ao verificar blocagem:', error);
        }
    },

    showBlocagemAlert(alertas, month) {
        const months = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
        const [year, m] = month.split('-');
        const monthLabel = `${months[parseInt(m) - 1]} ${year}`;

        let html = '';
        alertas.forEach(a => {
            const color = a.color || 'var(--warning-color)';
            const cofre = a.cofre !== undefined ? a.cofre : (a.sistema || 0);
            html += `
                <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.5rem 0.6rem; background: var(--bg-secondary); border-radius: 8px; margin-bottom: 0.4rem; border-left: 3px solid ${color}; font-size: 0.95rem;">
                    <strong style="color: ${color};">${a.label}</strong>
                    <span>No Cofre: <strong>${cofre}</strong> / Previsto: <strong>${a.previsto}</strong></span>
                    <span style="color: var(--error-color); font-weight: 700;">Faltam ${a.faltam}</span>
                </div>
            `;
        });

        const modal = document.getElementById('blocagemAlertModal');
        if (modal) {
            document.getElementById('blocagemAlertMonth').textContent = monthLabel;
            document.getElementById('blocagemAlertBody').innerHTML = html;
            modal.classList.add('active');
        }
    },

    closeBlocagemAlert() {
        const modal = document.getElementById('blocagemAlertModal');
        if (modal) modal.classList.remove('active');
    },
    // === Fim Alerta Blocagem ===

    init() {
        const savedToken = localStorage.getItem('token');
        if (savedToken) {
            this.token = savedToken;
            this.verifyToken();
        } else {
            this.showLogin();
        }
    },

    startSessionMonitor() {
        this.stopSessionMonitor();
        this.sessionMonitorInterval = setInterval(async () => {
            // Não verificar quando a aba está em background
            if (document.hidden) return;
            
            const token = localStorage.getItem('token');
            if (!token) { this.logout(); return; }

            try {
                const response = await fetch('/api/auth/verify', {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (!response.ok) {
                    console.log('Sessão inválida detectada pelo monitor (401 ou erro)');
                    this.logout();
                }
            } catch (error) {
                console.error('Erro no monitor de sessão:', error);
            }
        }, 3600000); // 1 hora
    },

    stopSessionMonitor() {
        if (this.sessionMonitorInterval) {
            clearInterval(this.sessionMonitorInterval);
            this.sessionMonitorInterval = null;
        }
    },

    async verifyToken() {
        try {
            const response = await fetch('/api/auth/verify', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${this.token}` }
            });

            if (response.ok) {
                const data = await response.json();
                // Removed serverSessionId check that was causing logouts in serverless env
                this.user = data.user;
                this.showApp();
            } else {
                this.logout();
            }
        } catch (error) {
            console.error('Erro ao verificar token:', error);
            this.logout();
        }
    },

    setAuth(token, user, serverSessionId) {
        this.token = token;
        this.user = user;
        localStorage.setItem('token', token);
        localStorage.setItem('serverSessionId', serverSessionId);
        this.showApp();
    },

    logout() {
        const wasActiveSession = Boolean(this._appShown);
        this.stopSessionMonitor();
        this.stopInactivityWatcher();
        this.stopBlocagemAlert();
        this.clearApiCache();
        this.token = null;
        this.user = null;
        this._appShown = false;
        localStorage.removeItem('token');
        localStorage.removeItem('serverSessionId');
        const calAlertModal = document.getElementById('calendarioAlertModal');
        if (calAlertModal) calAlertModal.classList.remove('active');
        if (wasActiveSession) {
            window.location.reload();
            return;
        }
        this.showLogin();
    },

    showLogin() {
        this.stopSessionMonitor();
        document.getElementById('loginView').classList.remove('hidden');
        document.getElementById('appView').classList.add('hidden');
    },

    showApp() {
        this._appShown = true;
        document.getElementById('loginView').classList.add('hidden');
        document.getElementById('appView').classList.remove('hidden');

        this.startSessionMonitor();
        this.startInactivityWatcher();

        document.getElementById('currentUser').textContent = this.user.username;
        const roleElement = document.getElementById('userRole');
        roleElement.textContent = this.user.role;
        roleElement.className = `badge badge-${this.user.role}`;

        const usersTab = document.getElementById('usersTab');
        const logsTab = document.getElementById('logsTab');

        if (this.user.role === 'master') {
            usersTab.classList.remove('hidden');
            logsTab.classList.remove('hidden');
            const filterUserContainer = document.getElementById('filterUserContainer'); if (filterUserContainer) filterUserContainer.classList.remove('hidden');
            const etqDeletedContainer = document.getElementById('etq-filterDeletedContainer'); if (etqDeletedContainer) etqDeletedContainer.classList.remove('hidden');
        } else {
            usersTab.classList.add('hidden');
            logsTab.classList.add('hidden');
            const filterUserContainer = document.getElementById('filterUserContainer'); if (filterUserContainer) filterUserContainer.classList.add('hidden');
            const etqDeletedContainer = document.getElementById('etq-filterDeletedContainer'); if (etqDeletedContainer) etqDeletedContainer.classList.add('hidden');
        }

        if (this.user.role === 'master') {
            // Fetch users once and populate both filters (eliminates duplicate API call)
            this.apiRequest('/api/users').then(async res => {
                if (res.ok) {
                    const users = await res.json();
                    [document.getElementById('filterUser'), document.getElementById('etq-filterUser')].forEach(sel => {
                        if (!sel) return;
                        sel.innerHTML = '<option value="">Todos</option>';
                        users.forEach(u => {
                            sel.innerHTML += `<option value="${u.id}">${app.escapeHtml(u.username)}</option>`;
                        });
                    });
                    const etqContainer = document.getElementById('etq-filterUserContainer');
                    if (etqContainer) etqContainer.classList.remove('hidden');
                }
            }).catch(e => console.error('Erro ao carregar usuários:', e));
        }
        
        // Carregar aba pela URL ou dashboard por padrão
        const pathView = window.location.pathname.replace('/', '').replace('.html', '') || 'dashboard';
        const validViews = ['dashboard','etiqueta','labels','montagem','blocagem','auditoria','fluxo','calculoTroco','clientes','blacklist','calendario','users','logs','extratoFinanceiro'];
        const initialView = validViews.includes(pathView) ? pathView : 'dashboard';
        this.switchTab(initialView);
        this.startBlocagemAlert();
        if (typeof blacklist !== 'undefined' && typeof blacklist.loadManagers === 'function') {
            blacklist.loadManagers();
        }

        // Verificar alertas do calendário ao entrar no sistema (com delay para não travar o carregamento)
        setTimeout(() => {
            if (typeof calendario !== 'undefined' && typeof calendario.checkAlerts === 'function') {
                calendario.checkAlerts();
            }
        }, 2000);

        // Back/forward do navegador
        window.onpopstate = (e) => {
            if (e.state && e.state.view) {
                this.switchTab(e.state.view);
            } else {
                const pv = window.location.pathname.replace('/', '') || 'dashboard';
                if (validViews.includes(pv)) this.switchTab(pv);
            }
        };
    },

    switchTab(viewName, options = {}) {
        if (viewName === 'desmontagem') viewName = 'labels';
        // Abas restritas a master (APIs de usuários/logs retornam 403 para outros perfis)
        if ((viewName === 'users' || viewName === 'logs') && (!this.user || this.user.role !== 'master')) {
            viewName = 'dashboard';
        }
        // Se o usuário clicou manualmente em outra aba enquanto estava em sessão vinda do Fluxo, limpar vínculo de retorno
        if (!options.preserveReturnToView && !options.fromDesmontagemReturn && typeof desmontagem !== 'undefined' && desmontagem.returnToView) {
            desmontagem.returnToView = null;
            if (viewName === 'labels' && desmontagem.isScanning) {
                desmontagem._cleanup();
            }
        }
        document.querySelectorAll('.nav-item').forEach(tab => tab.classList.remove('active'));
        const navItem = document.querySelector(`.nav-item[data-view="${viewName}"]`);
        if (navItem) navItem.classList.add('active');
        document.querySelectorAll('.view-content').forEach(view => view.classList.add('hidden'));
        const viewEl = document.getElementById(`${viewName}View`);
        if (viewEl) viewEl.classList.remove('hidden');

        // Atualizar título da guia e URL
        const tabTitles = {
            dashboard: 'Dashboard',
            etiqueta: 'Etiquetas',
            labels: 'Desmontagem',
            montagem: 'Montagem',
            blocagem: 'Blocagem',
            auditoria: 'Auditoria do Cofre',
            fluxo: 'Fluxo',
            extratoFinanceiro: 'Extrato Financeiro',
            calculoTroco: 'Cálculo de Troco',
            clientes: 'Clientes',
            blacklist: 'Black List',
            calendario: 'Calendário',
            users: 'Usuários',
            logs: 'Logs'
        };
        const title = tabTitles[viewName] || viewName;
        document.title = `${title} | Etiqueta LM Core`;
        const newUrl = `/${viewName === 'dashboard' ? '' : viewName}`;
        if (window.location.pathname !== newUrl) {
            history.pushState({ view: viewName }, title, newUrl);
        }

        if (viewName === 'dashboard') {
            if (typeof mainDashboard !== 'undefined') mainDashboard.loadData();
        } else if (viewName === 'etiqueta') {
            etiquetaModule.applyPresetFilter();
        } else if (viewName === 'labels') {
            if (options.skipInit) {
                desmontagem._prefetchLabels();
            } else {
                desmontagem.init();
            }
        } else if (viewName === 'montagem') {
            montagem.init();
        } else if (viewName === 'blocagem') {
            blocagem.load();
        } else if (viewName === 'auditoria') {
            if (typeof auditoria !== 'undefined') auditoria.init();
        } else if (viewName === 'fluxo') {
            fluxo.load();
        } else if (viewName === 'extratoFinanceiro') {
            if (typeof window.extrato !== 'undefined') window.extrato.init();
        } else if (viewName === 'calculoTroco') {
            if (!window.calculoTrocoInitialized) {
                calculoTrocoModule.init();
                window.calculoTrocoInitialized = true;
            }
            if (typeof calculoTrocoModule.onTabOpen === 'function') {
                calculoTrocoModule.onTabOpen();
            }
        } else if (viewName === 'clientes') {
            if (!window.clientesInitialized) {
                clientesModule.init();
                window.clientesInitialized = true;
            } else {
                clientesModule.loadClients();
            }
        } else if (viewName === 'blacklist') {
            if (typeof blacklist !== 'undefined') blacklist.load();
        } else if (viewName === 'calendario') {
            if (typeof calendario !== 'undefined') calendario.init();
        } else if (viewName === 'users') {
            userManagement.loadUsers();
        } else if (viewName === 'logs') {
            auditLogs.loadLogs();
        }
    },

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text || '';
        return div.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    },

    toggleSidebar() {
        const sidebar = document.getElementById('sidebar');
        if (sidebar) {
            sidebar.classList.toggle('collapsed');
        }
    },
    // === Cache de Respostas GET (evita chamadas duplicadas ao Firestore) ===
    _responseCache: new Map(),
    _CACHE_TTL: 2 * 60 * 1000, // 2 minutos

    async cachedApiRequest(url, ttlMs) {
        const cacheTtl = ttlMs || this._CACHE_TTL;
        const now = Date.now();
        const cached = this._responseCache.get(url);
        if (cached && (now - cached.timestamp < cacheTtl)) {
            return { ok: true, status: 200, json: async () => cached.data };
        }
        const response = await this.apiRequest(url);
        if (response.ok) {
            try {
                const data = await response.json();
                this._responseCache.set(url, { data, timestamp: now });
                return { ok: true, status: 200, json: async () => data };
            } catch(e) { /* fallthrough */ }
        }
        return response;
    },

    clearApiCache() { this._responseCache.clear(); },

    invalidateCacheFor(prefix) {
        for (const key of this._responseCache.keys()) {
            if (key.includes(prefix)) this._responseCache.delete(key);
        }
    },

    async apiRequest(url, options = {}, legacyBody = undefined) {
        // Suportar chamada legada de 3 argumentos: apiRequest(url, 'POST', bodyObj)
        if (typeof options === 'string') {
            options = {
                method: options,
                ...(legacyBody !== undefined ? { body: typeof legacyBody === 'string' ? legacyBody : JSON.stringify(legacyBody) } : {})
            };
        }

        const defaultOptions = {
            cache: 'no-store',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${this.token}`
            }
        };

        const mergedOptions = {
            ...defaultOptions,
            ...options,
            headers: { ...defaultOptions.headers, ...options.headers }
        };

        // Invalidar cache quando houver mutações
        const method = (mergedOptions.method || 'GET').toUpperCase();
        if (method !== 'GET') {
            const m = url.match(/\/api\/([^/?]+)/);
            if (m) this.invalidateCacheFor('/api/' + m[1]);
        }

        let response;
        try {
            response = await fetch(url, mergedOptions);
        } catch (error) {
            console.error('Fetch exception:', error);
            throw new Error(`Sem conexão. Verifique sua rede. Detalhes: ${error.message}`);
        }

        if (response.status === 401) {
            this.logout();
            throw new Error('Sessão expirada');
        }

        // Intercepta e protege response.json() contra respostas não-JSON (como erros 500/502 em HTML)
        response.json = async () => {
            try {
                const text = await response.text();
                try {
                    return JSON.parse(text);
                } catch (e) {
                    console.error(`Falha ao processar JSON (HTTP ${response.status}):`, text.substring(0, 200));
                    return { error: `Erro Interno (${response.status})` };
                }
            } catch (e) {
                return { error: 'Falha ao ler a resposta do servidor.' };
            }
        };

        return response;
    },

    async copyToClipboard(text) {
        return utils.copyToClipboard(text);
    }
};

// Utilitários
const utils = {
    formatDateTime(dateString) {
        if (!dateString) return '-';
        // 'YYYY-MM-DD' puro é interpretado como UTC (dia anterior em UTC-3) — forçar horário local
        const date = (typeof dateString === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateString))
            ? new Date(dateString + 'T00:00:00') : new Date(dateString);
        return date.toLocaleString('pt-BR').replace(',', '');
    },

    formatDate(dateString) {
        if (!dateString) return '-';
        // 'YYYY-MM-DD' puro é interpretado como UTC (dia anterior em UTC-3) — forçar horário local
        const date = (typeof dateString === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateString))
            ? new Date(dateString + 'T00:00:00') : new Date(dateString);
        return date.toLocaleDateString('pt-BR');
    },

    showError(elementId, message) {
        const element = document.getElementById(elementId);
        element.textContent = message;
        element.classList.remove('hidden');
    },

    hideError(elementId) {
        const element = document.getElementById(elementId);
        element.classList.add('hidden');
    },

    async copyToClipboard(text) {
        const showSuccess = () => {
            const toast = document.getElementById('toast');
            if (toast) {
                toast.textContent = 'Código copiado!';
                toast.className = 'toast show';
                setTimeout(() => toast.className = toast.className.replace('show', ''), 3000);
            } else {
                alert('Código copiado: ' + text);
            }
        };

        const fallbackCopy = (textToCopy) => {
            const textArea = document.createElement("textarea");
            textArea.value = textToCopy;
            textArea.style.position = "fixed";
            document.body.appendChild(textArea);
            textArea.focus();
            textArea.select();
            try {
                const successful = document.execCommand('copy');
                if (successful) {
                    showSuccess();
                } else {
                    alert('Falha ao copiar o código.');
                }
            } catch (err) {
                console.error('Fallback: Falha ao copiar', err);
                alert('Falha ao copiar o código.');
            }
            document.body.removeChild(textArea);
        };

        if (!navigator.clipboard) {
            fallbackCopy(text);
            return;
        }
        
        try {
            await navigator.clipboard.writeText(text);
            showSuccess();
        } catch (err) {
            console.error('Falha ao copiar usando clipboard API: ', err);
            fallbackCopy(text);
        }
    }
};

// Inicializar app
document.addEventListener('DOMContentLoaded', () => {
    app.init();

    // Forçar uppercase em todos os campos de texto digitáveis globalmente (exceto login, cadastro de usuário e texto formal de solicitação ao banco)
    document.addEventListener('input', function(e) {
        if (e.target.id === 'username' || e.target.id === 'newUsername' || e.target.id === 'calendarioModalBankRequestText') return;
        if (e.target.tagName === 'INPUT' && (e.target.type === 'text' || e.target.type === 'search') || e.target.tagName === 'TEXTAREA') {
            const start = e.target.selectionStart;
            const end = e.target.selectionEnd;
            e.target.value = e.target.value.toUpperCase();
            if (start !== null && end !== null) {
                e.target.setSelectionRange(start, end);
            }
        }
    }, false);

    // Lógica de expansão do Menu Lateral (Sidebar) com atraso de 10 segundos
    const sidebar = document.getElementById('sidebar');
    let expandTimeout = null;

    if (sidebar) {
        sidebar.addEventListener('mouseenter', () => {
            if (expandTimeout) clearTimeout(expandTimeout);
            // Só expande se ficar com o mouse em cima por 10 segundos (10000 ms)
            expandTimeout = setTimeout(() => {
                sidebar.classList.add('expanded');
            }, 10000);
        });

        sidebar.addEventListener('mouseleave', () => {
            if (expandTimeout) clearTimeout(expandTimeout);
            sidebar.classList.remove('expanded');
        });
    }

    // === Proteção Global contra Duplo Clique ===
    document.addEventListener('click', function(e) {
        const btn = e.target.closest('button.btn, button[onclick]');
        if (!btn) return;

        // Ignorar elementos já desabilitados
        if (btn.disabled || btn.classList.contains('btn-cooldown')) return;

        // Ignorar inputs, selects, close/cancel buttons
        if (btn.tagName === 'INPUT' || btn.tagName === 'SELECT') return;
        if (btn.classList.contains('close-btn') || btn.classList.contains('modal-close')) return;

        // Botões de seleção/checkbox: sem cooldown
        if (btn.type === 'checkbox' || btn.classList.contains('no-cooldown')) return;

        // Definir cooldown baseado no tipo de botão
        let cooldown = 1500; // 1.5s padrão

        // Botões de navegação/filtro: cooldown curto
        if (btn.classList.contains('nav-item') || 
            btn.classList.contains('etq-quick-date-btn') ||
            btn.dataset.period) {
            cooldown = 400;
        }

        // Botões secundários (editar, copiar, etc): cooldown curto
        if (btn.classList.contains('btn-secondary') || btn.classList.contains('btn-info')) {
            cooldown = 500;
        }

        // Aplicar cooldown visual
        btn.classList.add('btn-cooldown');
        btn.style.pointerEvents = 'none';
        btn.style.opacity = '0.6';

        setTimeout(() => {
            btn.classList.remove('btn-cooldown');
            btn.style.pointerEvents = '';
            btn.style.opacity = '';
        }, cooldown);
    }, true); // 'true' = fase de captura, executa ANTES dos handlers
});

// Intercept Enter key on inputs with a datalist to auto-select the first matching option
document.addEventListener('keydown', function(e) {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.getAttribute('list')) {
        const input = e.target;
        const datalist = document.getElementById(input.getAttribute('list'));
        if (datalist && input.value.trim() !== '') {
            const typedValue = input.value.toLowerCase().trim();
            const options = Array.from(datalist.options);
            
            // Tenta encontrar o valor exato, se não, pega o primeiro que começa ou inclui o texto
            let match = options.find(opt => opt.value.toLowerCase() === typedValue);
            if (!match) {
                match = options.find(opt => opt.value.toLowerCase().includes(typedValue));
            }
            
            if (match && input.value !== match.value) {
                input.value = match.value;
                input.dispatchEvent(new Event('input', { bubbles: true }));
                input.dispatchEvent(new Event('change', { bubbles: true }));
                input.blur(); // Remove focus
                e.preventDefault(); // Impede outros submits se aplicável
            }
        }
    }
});
