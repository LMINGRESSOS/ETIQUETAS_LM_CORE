const fs = require('fs');

// 1. Update index.html
let indexHtml = fs.readFileSync('index.html', 'utf8');

const oldHtml = `<div style="display: flex; gap: 1rem; align-items: center;">
                <div style="background: var(--bg-tertiary); padding: 0.3rem 0.6rem; border-radius: 6px; font-size: 0.85rem; border: 1px solid var(--border-color);">
                  <strong style="color: var(--success-color);">Desmontados:</strong> <span id="desmontagemDesmontadosCount" style="font-weight: bold;">0</span>
                </div>
                <div style="background: var(--bg-tertiary); padding: 0.3rem 0.6rem; border-radius: 6px; font-size: 0.85rem; border: 1px solid var(--border-color);">
                  <strong style="color: var(--warning-color);">Aguardando:</strong> <span id="desmontagemAguardandoCount" style="font-weight: bold;">0</span>
                </div>
                <div style="background: var(--bg-tertiary); padding: 0.3rem 0.6rem; border-radius: 6px; font-size: 0.85rem; border: 1px solid var(--border-color);">
                  <strong style="color: var(--error-color);">Parcial:</strong> <span id="desmontagemParcialCount" style="font-weight: bold;">0</span>
                </div>
              </div>`;

const newHtml = `<div style="display: flex; gap: 1rem; align-items: center;">
                <div id="filterDesmontadosBtn" onclick="if(window.desmontagem) desmontagem.toggleStatusFilter('desmontados')" style="background: var(--bg-tertiary); padding: 0.3rem 0.6rem; border-radius: 6px; font-size: 0.85rem; border: 1px solid var(--border-color); cursor: pointer; transition: 0.2s; user-select: none;" title="Filtrar Desmontados">
                  <strong style="color: var(--success-color);">Desmontados:</strong> <span id="desmontagemDesmontadosCount" style="font-weight: bold;">0</span>
                </div>
                <div id="filterAguardandoBtn" onclick="if(window.desmontagem) desmontagem.toggleStatusFilter('aguardando')" style="background: var(--bg-tertiary); padding: 0.3rem 0.6rem; border-radius: 6px; font-size: 0.85rem; border: 1px solid var(--border-color); cursor: pointer; transition: 0.2s; user-select: none;" title="Filtrar Aguardando">
                  <strong style="color: var(--warning-color);">Aguardando:</strong> <span id="desmontagemAguardandoCount" style="font-weight: bold;">0</span>
                </div>
                <div id="filterParcialBtn" onclick="if(window.desmontagem) desmontagem.toggleStatusFilter('parcial')" style="background: var(--bg-tertiary); padding: 0.3rem 0.6rem; border-radius: 6px; font-size: 0.85rem; border: 1px solid var(--border-color); cursor: pointer; transition: 0.2s; user-select: none;" title="Filtrar Parcial">
                  <strong style="color: var(--error-color);">Parcial:</strong> <span id="desmontagemParcialCount" style="font-weight: bold;">0</span>
                </div>
              </div>`;

if (indexHtml.includes(oldHtml)) {
    indexHtml = indexHtml.replace(oldHtml, newHtml);
} else {
    console.log("Could not find exactly the old HTML block in index.html. Trying regex.");
    // Fallback if formatting differs
    indexHtml = indexHtml.replace(
        /<div style="background: var\(--bg-tertiary\); padding: 0\.3rem 0\.6rem; border-radius: 6px; font-size: 0\.85rem; border: 1px solid var\(--border-color\);">\s*<strong style="color: var\(--success-color\);">Desmontados:<\/strong>/,
        '<div id="filterDesmontadosBtn" onclick="if(window.desmontagem) desmontagem.toggleStatusFilter(\'desmontados\')" style="background: var(--bg-tertiary); padding: 0.3rem 0.6rem; border-radius: 6px; font-size: 0.85rem; border: 1px solid var(--border-color); cursor: pointer; transition: 0.2s; user-select: none;" title="Filtrar Desmontados">\n                  <strong style="color: var(--success-color);">Desmontados:</strong>'
    );
    indexHtml = indexHtml.replace(
        /<div style="background: var\(--bg-tertiary\); padding: 0\.3rem 0\.6rem; border-radius: 6px; font-size: 0\.85rem; border: 1px solid var\(--border-color\);">\s*<strong style="color: var\(--warning-color\);">Aguardando:<\/strong>/,
        '<div id="filterAguardandoBtn" onclick="if(window.desmontagem) desmontagem.toggleStatusFilter(\'aguardando\')" style="background: var(--bg-tertiary); padding: 0.3rem 0.6rem; border-radius: 6px; font-size: 0.85rem; border: 1px solid var(--border-color); cursor: pointer; transition: 0.2s; user-select: none;" title="Filtrar Aguardando">\n                  <strong style="color: var(--warning-color);">Aguardando:</strong>'
    );
    indexHtml = indexHtml.replace(
        /<div style="background: var\(--bg-tertiary\); padding: 0\.3rem 0\.6rem; border-radius: 6px; font-size: 0\.85rem; border: 1px solid var\(--border-color\);">\s*<strong style="color: var\(--error-color\);">Parcial:<\/strong>/,
        '<div id="filterParcialBtn" onclick="if(window.desmontagem) desmontagem.toggleStatusFilter(\'parcial\')" style="background: var(--bg-tertiary); padding: 0.3rem 0.6rem; border-radius: 6px; font-size: 0.85rem; border: 1px solid var(--border-color); cursor: pointer; transition: 0.2s; user-select: none;" title="Filtrar Parcial">\n                  <strong style="color: var(--error-color);">Parcial:</strong>'
    );
}

// BUMP VERSION
indexHtml = indexHtml.replace(/v=124/g, 'v=125');

fs.writeFileSync('index.html', indexHtml);
console.log('Updated index.html');


// 2. Update desmontagem.js
let desJs = fs.readFileSync('js/components/desmontagem.js', 'utf8');

// Ensure we don't duplicate toggleStatusFilter
if (!desJs.includes('toggleStatusFilter')) {
    const fnDef = `
    activeStatusFilter: 'todos', // 'todos', 'desmontados', 'aguardando', 'parcial'

    toggleStatusFilter(status) {
        if (this.activeStatusFilter === status) {
            this.activeStatusFilter = 'todos'; // click again to toggle off
        } else {
            this.activeStatusFilter = status;
        }
        
        // Update visual styles
        const btns = {
            'desmontados': document.getElementById('filterDesmontadosBtn'),
            'aguardando': document.getElementById('filterAguardandoBtn'),
            'parcial': document.getElementById('filterParcialBtn')
        };
        
        for (const [key, btn] of Object.entries(btns)) {
            if (btn) {
                if (this.activeStatusFilter === 'todos') {
                    btn.style.opacity = '1';
                    btn.style.boxShadow = 'none';
                    btn.style.borderColor = 'var(--border-color)';
                } else if (this.activeStatusFilter === key) {
                    btn.style.opacity = '1';
                    btn.style.boxShadow = '0 0 0 2px var(--primary)';
                    btn.style.borderColor = 'var(--primary)';
                } else {
                    btn.style.opacity = '0.4';
                    btn.style.boxShadow = 'none';
                    btn.style.borderColor = 'var(--border-color)';
                }
            }
        }
        
        // Re-render
        if (this.historyData) {
            this.renderHistory(this.historyData);
        }
    },
    
    applyPresetFilter() {`;
    desJs = desJs.replace('applyPresetFilter() {', fnDef);
}

// Update renderHistory to apply activeStatusFilter
const filterInjectionPoint = /const displayData = selectedEvent\s*\?\s*this\.historyData\.filter\(d => \(d\.event_name \|\| ''\)\.toLowerCase\(\)\.includes\(selectedEvent\)\)\s*:\s*this\.historyData;/;

const newFilterCode = `let displayData = selectedEvent
            ? this.historyData.filter(d => (d.event_name || '').toLowerCase().includes(selectedEvent))
            : this.historyData;
            
        // Apply Status Filter
        if (this.activeStatusFilter && this.activeStatusFilter !== 'todos') {
            displayData = displayData.filter(d => {
                if (this.activeStatusFilter === 'aguardando') {
                    return d.is_pending === true || d.is_pending === 1;
                }
                const isTotal = d.is_total == 1 || (d.justification && d.justification.trim() !== '');
                if (this.activeStatusFilter === 'desmontados') {
                    return !d.is_pending && isTotal;
                }
                if (this.activeStatusFilter === 'parcial') {
                    return !d.is_pending && !isTotal;
                }
                return true;
            });
        }`;

if (filterInjectionPoint.test(desJs)) {
    desJs = desJs.replace(filterInjectionPoint, newFilterCode);
    
    // We also need to fix the counts. Counts should reflect the whole data or just the filtered data?
    // "aproveitando a coluna de status"
    // Usually summary buttons show the TOTAL counts irrespective of their own filter, so the user knows what they are clicking.
    // The counts are calculated below: desmontadosCount, aguardandoCount, parcialCount.
    // BUT if we filter displayData before counting, the counts will drop to 0 for the filtered-out statuses!
    // So we MUST count before we filter `displayData`!
    // Let's modify the script to count from `this.historyData` directly.
}

// WAIT: The counts in `desmontagem.js` are currently calculated by looping through `displayData`!
// If we filter `displayData` early, the counters will change.
// To fix this, we'll calculate counts from the unfiltered data (or rather, the event-filtered data).
// Let's replace the count logic entirely in `desmontagem.js`.

fs.writeFileSync('js/components/desmontagem.js', desJs);
console.log('Fixed js code partially, wait to fix counts.');
