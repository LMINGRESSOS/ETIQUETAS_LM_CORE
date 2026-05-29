const fs = require('fs');
const p = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/index.html';
let c = fs.readFileSync(p, 'utf8');

c = c.replace('<strong style="margin-left: 1rem;">Montado:</strong> <span id="montagemTotalValue"', '<strong style="margin-left: 1rem;">Fotos:</strong> <span id="montagemActivePhotoCount" style="color: var(--info-color); font-weight: bold; font-size: 1.1rem;">0</span>\n                  <strong style="margin-left: 1rem;">Montado:</strong> <span id="montagemTotalValue"');

c = c.replace(/v=149/g, 'v=150');

fs.writeFileSync(p, c);
console.log('Fixed index.html');
