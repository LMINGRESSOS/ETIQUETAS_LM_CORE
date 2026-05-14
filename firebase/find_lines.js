const fs = require('fs');
const lines = fs.readFileSync('public/index.html', 'utf8').split('\n');
let montStart = 0, desmontStart = 0;
lines.forEach((l, i) => {
    if (l.includes('id="montagemView"')) montStart = i;
    if (l.includes('id="desmontagemView"')) desmontStart = i;
});
console.log('Montagem starts at line ' + montStart);
console.log('Desmontagem starts at line ' + desmontStart);
