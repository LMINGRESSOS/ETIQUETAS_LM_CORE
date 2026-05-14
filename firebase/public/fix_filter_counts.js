const fs = require('fs');
let desJs = fs.readFileSync('js/components/desmontagem.js', 'utf8');

const regexOldCountsEnd = /const elDesmontados = document\.getElementById\('desmontagemDesmontadosCount'\);\s*if \(elDesmontados\)\s*elDesmontados\.textContent = desmontadosCount;\s*const elAguardando = document\.getElementById\('desmontagemAguardandoCount'\);\s*if \(elAguardando\)\s*elAguardando\.textContent = aguardandoCount;\s*const elParcial = document\.getElementById\('desmontagemParcialCount'\);\s*if \(elParcial\)\s*elParcial\.textContent = parcialCount;/;

desJs = desJs.replace(regexOldCountsEnd, ''); // Remove the old count DOM updates at the bottom

const regexOldCountsLoop = /let desmontadosCount = 0;\s*let aguardandoCount = 0;\s*let parcialCount = 0;/;
desJs = desJs.replace(regexOldCountsLoop, ''); // Remove the variable initializations

// Remove the `aguardandoCount++;` and `desmontadosCount++;` and `parcialCount++;` inside the loop
desJs = desJs.replace(/aguardandoCount\+\+;/g, '');
desJs = desJs.replace(/desmontadosCount\+\+;/g, '');
desJs = desJs.replace(/parcialCount\+\+;/g, '');

// Now we inject the new counting and filtering logic right before the empty check and sort
// The previous script already injected displayData logic:
// `let displayData = selectedEvent ? this.historyData.filter...`
// Let's replace that injection with our definitive one.

const fullReplacementTarget = /let displayData = selectedEvent[\s\S]*?\}\);\s*\}/; 
// Wait, regex might be tricky. Let's find exactly the block to replace.

// I will use a reliable string replacement method:
const blockStart = `let displayData = selectedEvent`;
const blockEnd = `// Ordenar por Status: 1. Aguardando, 2. Parcial, 3. Desmontado`;

if (desJs.includes(blockStart) && desJs.includes(blockEnd)) {
    const startIndex = desJs.indexOf(blockStart);
    const endIndex = desJs.indexOf(blockEnd);
    
    const newBlock = `let baseData = selectedEvent
            ? this.historyData.filter(d => (d.event_name || '').toLowerCase().includes(selectedEvent))
            : this.historyData;

        // Calculate counts from baseData
        let countDesmontados = 0;
        let countAguardando = 0;
        let countParcial = 0;

        baseData.forEach(d => {
            if (d.is_pending) {
                countAguardando++;
            } else {
                const isTotal = d.is_total == 1 || (d.justification && d.justification.trim() !== '');
                if (isTotal) countDesmontados++;
                else countParcial++;
            }
        });

        // Update DOM elements
        const elDesm = document.getElementById('desmontagemDesmontadosCount');
        const elAguar = document.getElementById('desmontagemAguardandoCount');
        const elParc = document.getElementById('desmontagemParcialCount');
        if (elDesm) elDesm.textContent = countDesmontados;
        if (elAguar) elAguar.textContent = countAguardando;
        if (elParc) elParc.textContent = countParcial;

        // Apply Status Filter
        let displayData = baseData;
        if (this.activeStatusFilter && this.activeStatusFilter !== 'todos') {
            displayData = baseData.filter(d => {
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
        }

        if (displayData.length === 0) {
            const tbody = document.getElementById('desmontagemHistoryTableBody');
            tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Nenhuma desmontagem encontrada para este filtro.</td></tr>';
            return;
        }
        
        `;
        
    desJs = desJs.substring(0, startIndex) + newBlock + desJs.substring(endIndex);
    
    // Clean up any remaining `if (displayData.length === 0)` right below it
    desJs = desJs.replace(/if \(displayData\.length === 0\) \{\s*tbody\.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Nenhuma desmontagem encontrada\.<\/td><\/tr>';\s*return;\s*\}/, '');
}

fs.writeFileSync('js/components/desmontagem.js', desJs);
console.log('Fixed counts and filtering logic');
