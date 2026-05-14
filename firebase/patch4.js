const fs = require('fs');
let c = fs.readFileSync('public/js/components/desmontagem.js', 'utf8');

// Fix the faulty POST override in save()
c = c.replace(/method: method,\r?\n\s*method: 'POST',/g, "method: method,");

// Add resetting editingId in _cleanup
c = c.replace(/this\.isScanning = false;/g, "this.isScanning = false;\n        this.editingId = null;");

// Fix editDisassembly logic to transition UI
const newEditDisassembly = `    async editDisassembly(id) {
        try {
            const response = await app.apiRequest('/api/disassemblies');
            if (!response.ok) throw new Error('Erro ao buscar histórico');
            const data = await response.json();
            const d = data.find(x => x.id === id);
            
            if (d) {
                this.editingId = id;
                this.eventName = d.event_name;
                
                try {
                    this.scannedLabels = d.scanned_labels ? JSON.parse(d.scanned_labels) : [];
                } catch(e) {
                    this.scannedLabels = [];
                }

                // Carregar troco avulso
                const avulsoInput = document.getElementById('desmontagemTrocoAvulso');
                if (avulsoInput) avulsoInput.value = d.loose_change || '';

                // Transition UI (simular confirmEvent)
                document.getElementById('btnStartDesmontagem').classList.add('hidden');
                document.getElementById('desmontagemContent').classList.remove('hidden');
                const historyContainer = document.getElementById('desmontagemHistoryContainer');
                if (historyContainer) historyContainer.classList.add('hidden');
                document.getElementById('desmontagemEventName').textContent = this.eventName;
                
                const btn = document.querySelector('button[onclick="desmontagem.save()"]');
                if (btn) btn.innerHTML = '💾 Atualizar Desmontagem';

                this.updateTable();
                utils.showToast('Desmontagem carregada para edição', 'info');
                
                // Rolar para o topo
                window.scrollTo({ top: 0, behavior: 'smooth' });
                
                const scanner = document.getElementById('desmontagemScannerInput');
                if (scanner) setTimeout(() => scanner.focus(), 100);
            }
        } catch (error) {
            console.error('Erro ao editar desmontagem:', error);
            utils.showToast('Erro ao carregar desmontagem', 'error');
        }
    }`;

c = c.replace(/async editDisassembly\(id\) \{[\s\S]*?(?=async deleteDisassembly)/, newEditDisassembly + '\n    \n    ');

fs.writeFileSync('public/js/components/desmontagem.js', c);
console.log("Fixed edit disassembly logic!");
