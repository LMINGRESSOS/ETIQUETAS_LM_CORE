const fs = require('fs');
const oldHtml = fs.readFileSync('test1.html', 'utf8');
const start = oldHtml.indexOf('<div id="etiquetaView"');
console.log(oldHtml.substring(start, start + 800));
