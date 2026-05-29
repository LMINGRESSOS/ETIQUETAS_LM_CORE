const fs = require('fs');
let p = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/desmontagem.js';
let c = fs.readFileSync(p, 'utf8');

c = c.replace(/\},,/g, '},');

fs.writeFileSync(p, c);
console.log('Fixed double comma syntax error.');

let pi = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/index.html';
let ci = fs.readFileSync(pi, 'utf8');
ci = ci.replace(/\?v=205/g, '?v=206');
fs.writeFileSync(pi, ci);
console.log('Bumped index.html to v=206');
