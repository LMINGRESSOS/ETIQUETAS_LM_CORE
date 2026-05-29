const fs = require('fs');

function patchFile(file, target, replacement) {
    let content = fs.readFileSync(file, 'utf8');
    content = content.replace(new RegExp(target, 'g'), replacement);
    fs.writeFileSync(file, content);
}

const montagemFile = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/montagem.js';
patchFile(montagemFile, '\\${a.created_by_username || \\'-\\'}', '\\${(a.created_by_username || \\'-\\').toUpperCase()}');

const desmontagemFile = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/desmontagem.js';
patchFile(desmontagemFile, '\\${d.created_by_username || \\'-\\'}', '\\${(d.created_by_username || \\'-\\').toUpperCase()}');

console.log('Fixed username casing in montagem and desmontagem history tables');
