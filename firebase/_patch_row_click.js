const fs = require('fs');
const file = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/etiqueta.js';
let content = fs.readFileSync(file, 'utf8');

// Use string replacements or regex in JS where it's safe from PS parser
content = content.replace(/onclick="etiquetaModule\.toggleRowSelect\([^)]+\)"/g, '');
content = content.replace(/onclick="etiquetaModule\.toggleGroupSelect\([^)]+\)"/g, '');

// Also remove cursor: pointer so they don't think it's clickable
content = content.replace(/style="cursor: pointer;/g, 'style="');

fs.writeFileSync(file, content);
console.log('Removed row click selection');
