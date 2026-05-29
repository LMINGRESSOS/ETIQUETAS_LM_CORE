const fs = require('fs');

const file = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/montagem.js';
let content = fs.readFileSync(file, 'utf8');

const uploadTarget = `                // Recarregar fotos no cache e re-renderizar se expandido
                await this._loadPhotos(assemblyId);
                if (this.expandedAssemblies.has(assemblyId)) {
                    this.renderAssemblies();
                }`;

const uploadReplacement = `                // Recarregar fotos no cache e atualizar a tabela
                await this._loadPhotos(assemblyId);
                await this.loadAssemblies();`;

const deleteTarget = `            if (response.ok) {
                await this._loadPhotos(assemblyId);
                if (this.expandedAssemblies.has(assemblyId)) {
                    this.renderAssemblies();
                }
            }`;

const deleteReplacement = `            if (response.ok) {
                await this._loadPhotos(assemblyId);
                await this.loadAssemblies();
            }`;

content = content.replace(uploadTarget, uploadReplacement);
content = content.replace(deleteTarget, deleteReplacement);

fs.writeFileSync(file, content);
console.log('Patched montagem.js photos');
