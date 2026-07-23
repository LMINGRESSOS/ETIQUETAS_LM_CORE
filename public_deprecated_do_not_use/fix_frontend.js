const fs = require('fs');

// --- 1. Fix app.js: formatDateTime remove comma ---
let appJs = fs.readFileSync('js/app.js', 'utf8');
appJs = appJs.replace(
    /return date\.toLocaleString\('pt-BR'\);/g,
    "return date.toLocaleString('pt-BR').replace(',', '');"
);
fs.writeFileSync('js/app.js', appJs);

// --- 2. Fix index.html: center THs ---
let indexHtml = fs.readFileSync('index.html', 'utf8');
// Find the <thead> elements for montagem and desmontagem and make them center
indexHtml = indexHtml.replace(/<th id="etq-statusHeader" class="hidden">Status<\/th>/g, '<th id="etq-statusHeader" class="hidden">Status</th>'); // noop to avoid touching wrong things

// We will add text-align: center to the THs of desmontagemHistoryTableBody and montagemHistoryTableBody by using generic CSS or inline style?
// It's easier to just add a CSS rule!
const cssRule = `
    #desmontagemHistoryTableBody td,
    #montagemHistoryTableBody td,
    #desmontagemContent table thead th,
    #montagemContent table thead th {
        text-align: center;
    }
`;
indexHtml = indexHtml.replace('</style>', cssRule + '\n  </style>');
fs.writeFileSync('index.html', indexHtml);

// --- 3. Fix desmontagem.js ---
let desJs = fs.readFileSync('js/components/desmontagem.js', 'utf8');

// Change toast notification
desJs = desJs.replace(
    /app\.showToast\(\`\\\$\\{autoCloseData\.closedCount\\} desmontagem\(ns\) parcial\(is\) antiga\(s\) foi\/foram concluída\(s\) automaticamente\.\`, 'info'\);/g,
    "app.showToast(`\\${autoCloseData.closedCount} desmontagem(ns) parcial(is) antiga(s) foi/foram concluída(s) automaticamente: \\${autoCloseData.closedEvents.join(', ')}`, 'info');"
);

// Change "Desmontado Automático" status badge
desJs = desJs.replace(
    /let statusLabel = isTotal \? '<span style="color: var\(--success-color\); font-weight: 600;">✔ Desmontado<\/span>' : '<span style="color: var\(--warning-color\); font-weight: 600;">⏳ Parcial<\/span>';/g,
    `let isAuto = d.justification && d.justification.includes('Automático');
            let statusLabel;
            if (isTotal) {
                statusLabel = isAuto ? '<span style="color: var(--primary); font-weight: 600;">🤖 Desmontado Auto</span>' : '<span style="color: var(--success-color); font-weight: 600;">✔ Desmontado</span>';
            } else {
                statusLabel = '<span style="color: var(--warning-color); font-weight: 600;">⏳ Parcial</span>';
            }`
);

// Also remove align-left classes or specific styles from the JS if they exist to allow CSS to work, but CSS might be enough if no inline text-align is overriding.
// wait, the name/event has <div style="display: flex; ..."> which might override alignment. Let's force center.
// "centralize as informacoes nas colunas" -> The flex layout in "Evento" column could be an issue, but standard CSS text-align center should handle text. We can change justify-content: space-between to justify-content: center.
desJs = desJs.replace(/justify-content: space-between;/g, 'justify-content: center; gap: 0.5rem;');
desJs = desJs.replace(/align-items: flex-start;/g, 'align-items: center;');
fs.writeFileSync('js/components/desmontagem.js', desJs);

// --- 4. Fix montagem.js ---
let monJs = fs.readFileSync('js/components/montagem.js', 'utf8');
monJs = monJs.replace(/justify-content: space-between;/g, 'justify-content: center; gap: 0.5rem;');
fs.writeFileSync('js/components/montagem.js', monJs);

console.log('All frontend fixes applied.');
