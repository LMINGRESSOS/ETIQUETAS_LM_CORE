const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');
const indices = [];
let idx = html.indexOf('<div id="calendarioView"');
while (idx !== -1) {
    indices.push(idx);
    idx = html.indexOf('<div id="calendarioView"', idx + 1);
}
console.log('calendarioView indices:', indices);

const dashIdx = html.indexOf('<!-- Nova View: Dashboard (Principal) -->');
console.log('dashIdx:', dashIdx);
