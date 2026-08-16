const { execSync } = require('child_process');
const output = execSync('node check_525.js', { encoding: 'utf8' });
const startIdx = output.indexOf('{');
const jsonStr = output.substring(startIdx);
const data = JSON.parse(jsonStr);

function getLabelValue(type) {
    if (!type) return 0;
    type = String(type).toLowerCase();
    if (type === '2') return 200;
    if (type === '5' || type === '10') return 300;
    if (type === 'bloco') return 250;
    if (type === 'moedas' || type === 'moeda') return 50;
    if (type === 'moedas_miudas' || type === 'moedas miudas') return 10;
    return 0;
}

let sum = 0;
data.scanned_labels_data.forEach(l => {
    sum += getLabelValue(l.note_type);
});
console.log("Total real calculado: " + sum);
console.log("Total gravado no DB: " + data.total_value);
