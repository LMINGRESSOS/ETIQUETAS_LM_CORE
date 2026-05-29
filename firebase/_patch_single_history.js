const fs = require('fs');
const file = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/etiqueta.js';
let content = fs.readFileSync(file, 'utf8');

const targetSingleStr = `<button class="btn btn-warning" style="padding: 0.4rem; display: inline-flex; align-items: center; justify-content: center;" onclick="etiquetaModule.viewHistory(\${label.id})" title="Ver Histórico">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline>
              </svg>
            </button>`;

if (content.includes(targetSingleStr)) {
    // Remove the button from inside the condition
    content = content.replace(targetSingleStr, '');
    
    // Add it outside the condition (after the Visualizar/Copy buttons, before the conditional block)
    const injectionPoint = `          \` : ''}
          \${(!isDeleted && (isMaster || label.created_by === app.user.id)) ? \``;
    
    const newContent = `          \` : ''}
          <button class="btn btn-warning" style="padding: 0.4rem; display: inline-flex; align-items: center; justify-content: center;" onclick="etiquetaModule.viewHistory(\${label.id})" title="Ver Histórico">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline>
              </svg>
          </button>
          \${(!isDeleted && (isMaster || label.created_by === app.user.id)) ? \``;
          
    content = content.replace(injectionPoint, newContent);
    fs.writeFileSync(file, content);
    console.log('Moved History button outside condition in renderSingleRow');
} else {
    console.log('targetSingleStr not found');
}
