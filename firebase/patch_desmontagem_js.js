const fs = require('fs');

let js = fs.readFileSync('public/js/components/desmontagem.js', 'utf8');

const oldUpdateTable = `    updateTable() {
        const avulsoInput = document.getElementById('desmontagemTrocoAvulso');`;

const newUpdateTable = `    updateTable() {
        const counts = { '2': 0, '5': 0, '10': 0, 'Bloco': 0, 'Moedas': 0 };
        this.scannedLabels.forEach(l => {
            let type = String(l.note_type).toLowerCase();
            if(type === '2') counts['2']++;
            else if(type === '5') counts['5']++;
            else if(type === '10') counts['10']++;
            else if(type === 'bloco') counts['Bloco']++;
            else if(type === 'moedas') counts['Moedas']++;
        });

        const totalsContainer = document.getElementById('desmontagemBoxTotalsContainer');
        if (totalsContainer) {
            if (this.scannedLabels.length === 0) {
                totalsContainer.innerHTML = '<span class="text-muted" style="font-size: 0.85rem;">Os subtotais aparecerão aqui ao ler etiquetas...</span>';
            } else {
                totalsContainer.innerHTML = 
                    '<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; font-size: 0.9rem;">' +
                    '<div style="background: var(--bg-card); padding: 0.5rem; border-radius: 6px; border: 1px solid var(--border-color); display: flex; justify-content: space-between;"><strong>Tipo 2:</strong> <span>' + counts['2'] + '</span></div>' +
                    '<div style="background: var(--bg-card); padding: 0.5rem; border-radius: 6px; border: 1px solid var(--border-color); display: flex; justify-content: space-between;"><strong>Tipo 5:</strong> <span>' + counts['5'] + '</span></div>' +
                    '<div style="background: var(--bg-card); padding: 0.5rem; border-radius: 6px; border: 1px solid var(--border-color); display: flex; justify-content: space-between;"><strong>Tipo 10:</strong> <span>' + counts['10'] + '</span></div>' +
                    '<div style="background: var(--bg-card); padding: 0.5rem; border-radius: 6px; border: 1px solid var(--border-color); display: flex; justify-content: space-between;"><strong>Bloco:</strong> <span>' + counts['Bloco'] + '</span></div>' +
                    '<div style="background: var(--bg-card); padding: 0.5rem; border-radius: 6px; border: 1px solid var(--border-color); display: flex; justify-content: space-between; grid-column: span 2;"><strong>Moedas:</strong> <span>' + counts['Moedas'] + '</span></div>' +
                    '</div>';
            }
        }

        const avulsoInput = document.getElementById('desmontagemTrocoAvulso');`;

js = js.replace(oldUpdateTable, newUpdateTable);

// Also need to handle toggle logic
// In stop(), show btnStart, hide desmontagemContent, show History
// In _cleanup(), it already does this.
// In start(), it hides History, shows desmontagemContent.
// Wait, start() doesn't do it directly. start() opens the modal.
// Then they select the event and click "Iniciar".
// The "Iniciar" logic is in `initScanner()`.

const oldInitScanner = `    initScanner() {
        const select = document.getElementById('desmontagemEventSelect');
        this.editingEventName = select.options[select.selectedIndex].text;
        
        document.getElementById('desmontagemEventName').textContent = this.editingEventName;
        document.getElementById('desmontagemEventModal').classList.remove('active');
        
        document.getElementById('btnStartDesmontagem').classList.add('hidden');
        document.getElementById('desmontagemHistoryContainer').classList.add('hidden');
        document.getElementById('desmontagemContent').classList.remove('hidden');`;

const newInitScanner = `    initScanner() {
        const select = document.getElementById('desmontagemEventSelect');
        this.editingEventName = select.options[select.selectedIndex].text;
        
        document.getElementById('desmontagemEventName').textContent = this.editingEventName;
        document.getElementById('desmontagemEventModal').classList.remove('active');
        
        document.getElementById('btnStartDesmontagem').classList.add('hidden');
        document.getElementById('desmontagemHistoryContainer').classList.add('hidden');
        document.getElementById('desmontagemContent').classList.remove('hidden');
        document.getElementById('desmontagemActiveHeader').classList.remove('hidden');`;

const oldCleanup = `        document.getElementById('btnStartDesmontagem').classList.remove('hidden');
        document.getElementById('desmontagemContent').classList.add('hidden');
        document.getElementById('desmontagemHistoryContainer').classList.remove('hidden');`;

const newCleanup = `        document.getElementById('btnStartDesmontagem').classList.remove('hidden');
        document.getElementById('desmontagemContent').classList.add('hidden');
        document.getElementById('desmontagemActiveHeader').classList.add('hidden');
        document.getElementById('desmontagemHistoryContainer').classList.remove('hidden');`;

js = js.replace(oldInitScanner, newInitScanner);
js = js.replace(oldCleanup, newCleanup);

fs.writeFileSync('public/js/components/desmontagem.js', js);
console.log('Script patched');
