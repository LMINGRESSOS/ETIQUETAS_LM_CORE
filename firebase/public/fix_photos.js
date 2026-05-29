const fs = require('fs');
const p = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/montagem.js';
let c = fs.readFileSync(p, 'utf8');

c = c.replace(
    "document.getElementById('montagemEventName').textContent = this.eventName + ' (Edição)';",
    "document.getElementById('montagemEventName').textContent = this.eventName + ' (Edição)';\n                const photoCountEl = document.getElementById('montagemActivePhotoCount');\n                if (photoCountEl) photoCountEl.textContent = a.photo_count || 0;"
);

fs.writeFileSync(p, c);
console.log('Fixed montagem.js for photos');
