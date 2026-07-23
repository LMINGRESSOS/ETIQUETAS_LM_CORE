// Gerenciador de estado da aplicação
const app = {
    token: null,
    user: null,
    apiUrl: window.location.hostname === 'localhost' ? 'http://localhost:3000' : 'https://etiqueta-lm-core.uc.r.appspot.com',

    escapeHtml(unsafe) {
        if (!unsafe) return '';
        return String(unsafe)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    },

    // === Loading ===
    _loadingCount: 0,
    showLoading(msg) {
        // Disabled per user request
    },
    async updateLoadingMessage(msg) {
        // Disabled per user request
    },
    hideLoading(force = false) {
        // Disabled per user request
    },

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

        const savedToken = localStorage.getItem('token');
        if (savedToken) {
            this._inactivityTimer = setTimeout(() => this.showInactivityWarning(), this.INACTIVITY_TIMEOUT);
        }
    },

    showInactivityWarning() {
        this._countdownValue = this.COUNTDOWN_SECONDS;
        const modal = document.getElementById('inactivityModal');
        const counter = document.getElementById('inactivityCountdown');
        if (modal && counter) {
            counter.textContent = this._countdownValue;
            modal.style.display = 'flex';

            this._countdownTimer = setInterval(() => {
                this._countdownValue--;
                counter.textContent = this._countdownValue;
                if (this._countdownValue <= 0) {
                    this.logout(true);
                }
            }, 1000);
        }
    },

    startInactivityWatcher() {
        const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'];
        const handler = () => { if (this.token) this.resetInactivityTimer(); };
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
    // === Fim Inatividade ===    // === Fim Loading Antigo Removido === ===

    // === Alerta Blocagem (a cada 1h) ===
    BLOCAGEM_CHECK_INTERVAL: 60 * 60 * 1000, // 1 hora
    _blocagemTimer: null,

    startBlocagemAlert() {
        this.stopBlocagemAlert();
        // Primeira verificação após 5 segundos (dar tempo de carregar)
        setTimeout(() => this.checkBlocagem(), 5000);
        // Repetir a cada 1h
        this._blocagemTimer = setInterval(() => this.checkBlocagem(), this.BLOCAGEM_CHECK_INTERVAL);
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
            
            const previsao = data.previsao;
            const sistemaCounts = data.sistema;

            const tipos = [
                { key: 'tipo_2',     type: '2',     label: 'Tipo 2',  color: '#3498db' },
                { key: 'tipo_5',     type: '5',     label: 'Tipo 5',  color: '#e74c3c' },
                { key: 'tipo_10',    type: '10',    label: 'Tipo 10', color: '#2ecc71' },
                { key: 'tipo_bloco', type: 'bloco', label: 'Bloco',   color: '#9b59b6' },
                { key: 'tipo_moedas',type: 'moedas',label: 'Moedas',  color: '#f1c40f' }
            ];

            const alertas = [];
            for (const t of tipos) {
                const previsto = parseInt(previsao[t.key], 10) || 0;
                if (previsto === 0) continue;
                
                const sistema = sistemaCounts[t.key] || 0;
                
                if (sistema < previsto) {
                    alertas.push({ label: t.label, color: t.color, sistema, previsto, faltam: previsto - sistema });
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
        const colorMap = {
            'Tipo 2': '#3498db',
            'Tipo 5': '#9b59b6',
            'Tipo 10': '#722f37',
            'Bloco': '#e67e22',
            'Moedas': '#f1c40f'
        };
        alertas.forEach(a => {
            const color = colorMap[a.label] || 'var(--warning-color)';
            html += `
                <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.5rem 0.6rem; background: var(--bg-secondary); border-radius: 8px; margin-bottom: 0.4rem; border-left: 3px solid ${color}; font-size: 0.95rem;">
                    <strong style="color: ${color};">${a.label}</strong>
                    <span>Sistema: <strong>${a.sistema}</strong> / Previsto: <strong>${a.previsto}</strong></span>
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
        }, 120000);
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
                const savedSessionId = localStorage.getItem('serverSessionId');
                if (savedSessionId && savedSessionId !== data.serverSessionId) {
                    console.log('Servidor foi reiniciado - sessão invalidada');
                    this.logout();
                    return;
                }
                localStorage.setItem('serverSessionId', data.serverSessionId);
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
        this.stopSessionMonitor();
        this.stopInactivityWatcher();
        this.stopBlocagemAlert();
        this.token = null;
        this.user = null;
        localStorage.removeItem('token');
        localStorage.removeItem('serverSessionId');
        this.showLogin();
    },

    showLogin() {
        this.stopSessionMonitor();
        document.getElementById('loginView').classList.remove('hidden');
        document.getElementById('appView').classList.add('hidden');
    },
    
    async showApp() {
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
        } else {
            usersTab.classList.add('hidden');
            logsTab.classList.add('hidden');
            const filterUserContainer = document.getElementById('filterUserContainer'); if (filterUserContainer) filterUserContainer.classList.add('hidden');
        }

        if (this.user.role === 'master') {
            if (typeof dashboard !== 'undefined' && dashboard.loadUsersForFilter) dashboard.loadUsersForFilter();
            if (typeof etiquetaModule !== 'undefined' && etiquetaModule.loadUsersForFilter) etiquetaModule.loadUsersForFilter();
        }
        
        // Mudar para a aba Dashboard por padrão ao logar
        this.switchTab('dashboard');

        // Iniciar alerta de blocagem
        this.startBlocagemAlert();
    },

    switchTab(viewName) {
        document.querySelectorAll('.nav-item').forEach(tab => tab.classList.remove('active'));
        const navItem = document.querySelector(`.nav-item[data-view="${viewName}"]`);
        if (navItem) navItem.classList.add('active');
        document.querySelectorAll('.view-content').forEach(view => view.classList.add('hidden'));
        document.getElementById(`${viewName}View`).classList.remove('hidden');

        // Fechar qualquer modal que esteja aberto
        document.querySelectorAll('.modal').forEach(m => {
            m.classList.remove('active');
            m.style.display = 'none'; // Para garantir compatibilidade com modais que usam style.display
        });

        if (viewName === 'dashboard') {
            if (typeof mainDashboard !== 'undefined') mainDashboard.loadData();
        } else if (viewName === 'etiqueta') {
            etiquetaModule.loadLabels();
        } else if (viewName === 'labels') {
            desmontagem.init();
        } else if (viewName === 'montagem') {
            montagem.init();
        } else if (viewName === 'blocagem') {
            blocagem.load();
        } else if (viewName === 'fluxo') {
            fluxo.load();
        } else if (viewName === 'calculoTroco') {
            if (!window.calculoTrocoInitialized) {
                calculoTrocoModule.init();
                window.calculoTrocoInitialized = true;
            }
        } else if (viewName === 'clientes') {
            if (!window.clientesInitialized) {
                clientesModule.init();
                window.clientesInitialized = true;
            } else {
                clientesModule.loadClients();
            }
        } else if (viewName === 'users') {
            userManagement.loadUsers();
        } else if (viewName === 'logs') {
            auditLogs.loadLogs();
        } else if (viewName === 'blacklist') {
            blacklist.load();
        }
    },

    toggleSidebar() {
        const sidebar = document.getElementById('sidebar');
        if (sidebar) {
            sidebar.classList.toggle('collapsed');
        }
    },

    async apiRequest(url, options = {}) {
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

        const response = await fetch(url, mergedOptions);

        if (response.status === 401) {
            this.logout();
            throw new Error('Sessão expirada');
        }

        return response;
    },

    async copyToClipboard(text) {
        return utils.copyToClipboard(text);
    },

    debounce(fn, delay = 300) {
        let timer;
        return function(...args) {
            clearTimeout(timer);
            timer = setTimeout(() => fn.apply(this, args), delay);
        };
    },
};

// Utilitários
const utils = {
    formatDateTime(dateString) {
        if (!dateString) return '-';
        const date = new Date(dateString);
        return date.toLocaleString('pt-BR').replace(',', '');
    },

    formatDate(dateString) {
        if (!dateString) return '-';
        const date = new Date(dateString);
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

    // Force uppercase via CSS (much more performant than JS handler)
    const styleEl = document.createElement('style');
    styleEl.textContent = 'input[type="text"], input[type="search"], textarea { text-transform: uppercase; } #username { text-transform: none !important; }';
    document.head.appendChild(styleEl);
    // Only transform actual values on form submission/blur
    document.addEventListener('change', function(e) {
        if (e.target.id === 'username') return;
        if ((e.target.tagName === 'INPUT' && (e.target.type === 'text' || e.target.type === 'search')) || e.target.tagName === 'TEXTAREA') {
            e.target.value = e.target.value.toUpperCase();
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
        const btn = e.target.closest('button, .btn, [onclick]');
        if (!btn) return;

        // Ignorar elementos já desabilitados
        if (btn.disabled || btn.classList.contains('btn-cooldown')) return;

        // Ignorar inputs e selects
        if (btn.tagName === 'INPUT' || btn.tagName === 'SELECT') return;

        // Definir cooldown baseado no tipo de botão
        let cooldown = 1500; // 1.5s padrão

        // Botões de navegação/filtro: cooldown curto
        if (btn.classList.contains('nav-item') || 
            btn.classList.contains('etq-quick-date-btn') ||
            btn.dataset.period) {
            cooldown = 400;
        }

        // Botões de seleção/checkbox: sem cooldown
        if (btn.type === 'checkbox' || btn.classList.contains('no-cooldown')) {
            return;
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
