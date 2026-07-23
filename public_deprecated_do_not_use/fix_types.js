const fs = require('fs');
let p = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/desmontagem.js';
let c = fs.readFileSync(p, 'utf8');

c = c.replace(
    /const isExpanded = this\.expandedDisassemblies\.has\(d\.id\);/g,
    'const isExpanded = this.expandedDisassemblies.has(String(d.id));'
);

c = c.replace(
    /toggleDisassemblyExpand\(event, id\) \{\s*if \(this\.expandedDisassemblies\.has\(id\)\) \{/g,
    'toggleDisassemblyExpand(event, id) {\n        const strId = String(id);\n        if (this.expandedDisassemblies.has(strId)) {'
);

c = c.replace(
    /this\.expandedDisassemblies\.delete\(id\);/g,
    'this.expandedDisassemblies.delete(String(id));'
);

c = c.replace(
    /this\.expandedDisassemblies\.add\(id\);/g,
    'this.expandedDisassemblies.add(String(id));'
);

fs.writeFileSync(p, c);
console.log('Fixed expandedDisassemblies Set checks to use strings.');

let pi = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/index.html';
let ci = fs.readFileSync(pi, 'utf8');
ci = ci.replace(/\?v=203/g, '?v=204');
fs.writeFileSync(pi, ci);
console.log('Bumped index.html to v=204');
