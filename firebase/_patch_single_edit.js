const fs = require('fs');
const file = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/etiqueta.js';
let content = fs.readFileSync(file, 'utf8');

const oldEditBtn = `<button class="btn btn-secondary" style="padding: 0.4rem; display: inline-flex; align-items: center; justify-content: center;" onclick="labelEditor.openModal(\${label.id})" title="Editar">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
            </button>`;

if (content.includes(oldEditBtn)) {
    content = content.replace(oldEditBtn, '');
    
    const injectPoint = `<circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline>
              </svg>
          </button>`;
          
    content = content.replace(injectPoint, injectPoint + '\n          ' + oldEditBtn);
    fs.writeFileSync(file, content);
    console.log('Moved Edit button outside condition in renderSingleRow');
} else {
    console.log('oldEditBtn not found');
}
