const fs = require('fs');
const lines = fs.readFileSync('public/index.html', 'utf8').split('\n');
let montStart = 0, labelsStart = 0;
lines.forEach((l, i) => {
    if (l.includes('id="montagemView"')) montStart = i;
    if (l.includes('id="labelsView"')) labelsStart = i;
});
console.log('Montagem starts at line ' + montStart);
console.log('Labels (Desmontagem) starts at line ' + labelsStart);
