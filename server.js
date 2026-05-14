const { exec } = require('child_process');
const path = require('path');
const fs = require('fs');

// URL da versão online (Firebase)
const ONLINE_URL = 'https://etiqueta-lm-core.web.app';

// === DEBUG LOGGER ===
const logDir = process.pkg ? path.dirname(process.execPath) : __dirname;
const logPath = path.join(logDir, 'server_debug.log');
const logDebug = (msg) => {
    try {
        const timestamp = new Date().toISOString();
        fs.appendFileSync(logPath, `[${timestamp}] [PID:${process.pid}] ${msg}\n`);
    } catch (e) {}
};

logDebug('--- LAUNCHER STARTING ---');
console.log('═══════════════════════════════════════════════════════');
console.log('  Etiquetas LM Core — Iniciando...');
console.log('═══════════════════════════════════════════════════════');

// === SINCRONIZAÇÃO DO RELÓGIO DO WINDOWS ===
function syncWindowsClock(callback) {
    if (process.platform !== 'win32') {
        callback();
        return;
    }

    console.log('[INFO] Sincronizando relógio do Windows...');
    exec('net start w32time 2>nul & w32tm /resync /force', { shell: 'cmd.exe' }, (error, stdout, stderr) => {
        if (error) {
            logDebug(`Clock sync falhou: ${error.message}`);
            console.log('[AVISO] Sincronização do relógio falhou (rode como Administrador para garantir).');
        } else {
            logDebug('Clock sync realizado com sucesso');
            console.log('[INFO] Relógio sincronizado com sucesso.');
        }
        callback();
    });
}

// === ABRIR NAVEGADOR ===
function openBrowser() {
    console.log(`[INFO] Abrindo: ${ONLINE_URL}`);
    logDebug(`Abrindo navegador: ${ONLINE_URL}`);

    // Tenta Chrome primeiro, cai para o navegador padrão se falhar
    const chromeCmd = `start chrome "${ONLINE_URL}"`;
    const defaultCmd = `start "" "${ONLINE_URL}"`;

    exec(chromeCmd, { shell: 'cmd.exe' }, (err) => {
        if (err) {
            logDebug(`Chrome falhou, usando navegador padrão: ${err.message}`);
            exec(defaultCmd, { shell: 'cmd.exe' });
        }
    });

    // Minimizar janela do console após abrir
    setTimeout(() => {
        const minimizeScript = `powershell -command "$t = '[DllImport(\\\"user32.dll\\\")] public static extern bool ShowWindow(int handle, int state);'; Add-Type -MemberDefinition $t -Name Win -Namespace W; [W.Win]::ShowWindow((Get-Process -Id $pid).MainWindowHandle, 6)"`;
        exec(minimizeScript, { shell: 'cmd.exe' });
    }, 1500);

    // Encerrar o processo após abrir o navegador
    setTimeout(() => {
        logDebug('Launcher encerrado após abrir navegador.');
        console.log('[INFO] Navegador aberto. Encerrando launcher.');
        process.exit(0);
    }, 5000);
}

// Fluxo principal: sincroniza relógio → abre navegador → encerra
syncWindowsClock(() => {
    openBrowser();
});

// Tratamento de erros
process.on('uncaughtException', (err) => {
    logDebug(`UNCAUGHT EXCEPTION: ${err.message}`);
    console.error('Erro:', err);
});
