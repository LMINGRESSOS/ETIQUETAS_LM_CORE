const fs = require('fs');
const file = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/functions/index.js';
let content = fs.readFileSync(file, 'utf8');
content = content.replace('\\n// bump', '// bump');
fs.writeFileSync(file, content);
console.log('Fixed syntax error');
