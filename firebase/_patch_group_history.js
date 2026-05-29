const fs = require('fs');
const file = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/etiqueta.js';
let content = fs.readFileSync(file, 'utf8');

const targetStr = `<button class="btn btn-info" style="padding: 0.4rem; display: inline-flex; align-items: center; justify-content: center;" onclick="etiquetaModule.printGroup(\${group.id})" title="Visualizar Lote">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
              <circle cx="12" cy="12" r="3"></circle>
            </svg>
          </button>`;

const replaceStr = targetStr + `
          <button class="btn btn-warning" style="padding: 0.4rem; display: inline-flex; align-items: center; justify-content: center;" onclick="etiquetaModule.viewHistory(\${base.id})" title="Ver Histórico do Lote">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline>
            </svg>
          </button>`;

if (content.includes(targetStr)) {
    content = content.replace(targetStr, replaceStr);
    fs.writeFileSync(file, content);
    console.log('Added history button to group row');
} else {
    console.log('Target string not found');
}
