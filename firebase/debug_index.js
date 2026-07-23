const fs = require('fs');
let newHtml = fs.readFileSync('public/index.html', 'utf8');
const calStart = newHtml.indexOf('<div id="calendarioView"');
const etqStart = newHtml.indexOf('<div id="etiquetaView"');
const dashStart = newHtml.indexOf('<!-- Nova View: Dashboard (Principal) -->');
console.log('calStart:', calStart, 'etqStart:', etqStart, 'dashStart:', dashStart);
