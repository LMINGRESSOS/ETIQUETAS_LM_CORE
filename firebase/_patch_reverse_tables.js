const fs = require('fs');

function patchFile(file, target, replacement) {
    let content = fs.readFileSync(file, 'utf8');
    content = content.replace(target, replacement);
    fs.writeFileSync(file, content);
}

const montagemFile = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/montagem.js';
patchFile(montagemFile, 'newEntries.forEach(e => {', '[...newEntries].reverse().forEach(e => {');
patchFile(montagemFile, 'this.scannedLabels.forEach(label => {', '[...this.scannedLabels].reverse().forEach(label => {');

const desmontagemFile = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/desmontagem.js';
patchFile(desmontagemFile, 'this.scannedLabels.forEach(label => {', '[...this.scannedLabels].reverse().forEach(label => {');

console.log('Reversed order of rendering for scanned labels and loose change');
