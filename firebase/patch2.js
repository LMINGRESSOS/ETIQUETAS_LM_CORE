const fs = require('fs');
let c = fs.readFileSync('public/js/components/desmontagem.js', 'utf8');

// 1. Add editingId state
c = c.replace(/eventName: '',/, "eventName: '',\n    editingId: null,");

// 2. Add edit button to table
c = c.replace(/<button class="btn btn-error" style="padding: 0\.3rem;" onclick="event\.stopPropagation\(\); desmontagem\.deleteDisassembly\(\$\{d\.id\}\)" title="Excluir Desmontagem">🗑️<\/button>/g, 
`<button class="btn btn-secondary" style="padding: 0.3rem; margin-right: 0.25rem;" onclick="event.stopPropagation(); desmontagem.editDisassembly(\${d.id})" title="Editar Desmontagem">✏️</button>
                        <button class="btn btn-error" style="padding: 0.3rem;" onclick="event.stopPropagation(); desmontagem.deleteDisassembly(\${d.id})" title="Excluir Desmontagem">🗑️</button>`);

// 3. Add editDisassembly function
const editFunc = `
    async editDisassembly(id) {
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

                document.getElementById('desmontagemEventInput').value = this.eventName;
                
                this.updateUI();
                utils.showToast('Desmontagem carregada para edição', 'info');
                
                // Rolar para o topo
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }
        } catch (error) {
            console.error('Erro ao editar desmontagem:', error);
            utils.showToast('Erro ao carregar desmontagem', 'error');
        }
    },
`;

c = c.replace(/async deleteDisassembly/, editFunc + '\n    async deleteDisassembly');

// 4. Update saveDisassembly to use PUT if editingId is set
c = c.replace(/const response = await app\.apiRequest\('\/api\/disassemblies', \{/, 
`const url = this.editingId ? \`/api/disassemblies/\${this.editingId}\` : '/api/disassemblies';
            const method = this.editingId ? 'PUT' : 'POST';
            const response = await app.apiRequest(url, {
                method: method,`);

// 5. Reset editingId in clearSession
c = c.replace(/this\.eventName = '';/, "this.eventName = '';\n        this.editingId = null;");

// 6. Change "Salvar" button text if editing
c = c.replace(/btn\.innerHTML = '💾 Salvar Desmontagem';/g, "btn.innerHTML = this.editingId ? '💾 Atualizar Desmontagem' : '💾 Salvar Desmontagem';");

fs.writeFileSync('public/js/components/desmontagem.js', c);
console.log("Added edit logic to desmontagem.js!");
