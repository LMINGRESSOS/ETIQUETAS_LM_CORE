const fs = require('fs');

let p = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/desmontagem.js';
let c = fs.readFileSync(p, 'utf8');

c = c.replace(
    /toggleDisassemblyExpand\(event, id\) \{\s*if \(event\.target\.tagName\.toLowerCase\(\) === 'button' \|\| event\.target\.closest\('button'\)\) \{\s*return;\s*\}\s*if \(this\.expandedDisassemblies\.has\(id\)\) \{/,
    'toggleDisassemblyExpand(event, id) {\n        if (this.expandedDisassemblies.has(id)) {'
);

fs.writeFileSync(p, c);
console.log('desmontagem.js toggleDisassemblyExpand fixed.');

// Bump cache to v=202
p = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/index.html';
c = fs.readFileSync(p, 'utf8');
c = c.replace(/\?v=201/g, '?v=202');
fs.writeFileSync(p, c);
console.log('index.html cache bumped to v=202');
