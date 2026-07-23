const fs = require('fs');
let appJs = fs.readFileSync('public/js/app.js', 'utf8');

// Replace default dashboard tab selection with URL parameter check
const defaultTabCode = `// Mudar para a aba Dashboard por padrão ao logar
        this.switchTab('dashboard');`;

const newDefaultTabCode = `// Mudar para a aba baseada na URL ou Dashboard por padrão
        const urlParams = new URLSearchParams(window.location.search);
        const tab = urlParams.get('tab') || 'dashboard';
        this.switchTab(tab);`;

if (appJs.includes(defaultTabCode)) {
    appJs = appJs.replace(defaultTabCode, newDefaultTabCode);
} else {
    // try slightly different spacing
    appJs = appJs.replace(/this\.switchTab\('dashboard'\);/, newDefaultTabCode);
}

// Add URL pushing and title changing to switchTab
const switchTabStart = `switchTab(viewName) {`;
const switchTabReplacement = `switchTab(viewName) {
        // Update URL and Title
        const titleMap = {
            'dashboard': 'Dashboard Principal',
            'montagem': 'Montagem',
            'desmontagem': 'Desmontagem',
            'blocagem': 'Blocagem',
            'fluxo': 'Fluxo Financeiro',
            'blacklist': 'Black List',
            'clientes': 'Parceiros B2B',
            'calendario': 'Calendário de Provisões',
            'etiqueta': 'Consumo de Etiquetas',
            'users': 'Usuários',
            'logs': 'Logs de Auditoria'
        };
        document.title = 'Etiquetas LM Core' + (titleMap[viewName] ? ' - ' + titleMap[viewName] : '');
        
        try {
            const url = new URL(window.location);
            url.searchParams.set('tab', viewName);
            window.history.pushState({ tab: viewName }, '', url);
        } catch (e) {
            console.error('Failed to push state', e);
        }
`;

if (appJs.includes(switchTabStart) && !appJs.includes('window.history.pushState')) {
    appJs = appJs.replace(switchTabStart, switchTabReplacement);
}

// Add popstate listener so back button works
if (!appJs.includes('window.addEventListener(\'popstate\'')) {
    const initCode = `init() {`;
    const initReplacement = `init() {
        // Handle back/forward navigation
        window.addEventListener('popstate', (event) => {
            if (event.state && event.state.tab) {
                this.switchTab(event.state.tab);
            } else {
                const urlParams = new URLSearchParams(window.location.search);
                const tab = urlParams.get('tab') || 'dashboard';
                this.switchTab(tab);
            }
        });
`;
    appJs = appJs.replace(initCode, initReplacement);
}

fs.writeFileSync('public/js/app.js', appJs, 'utf8');
