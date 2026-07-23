const fs = require('fs');
let html = fs.readFileSync('public/index.html', 'utf8');

html = html.replace('id="dashCalendario"', 'id="calendarioView"');
html = html.replace('id="dashEtiqueta"', 'id="etiquetaView"');

fs.writeFileSync('public/index.html', html, 'utf8');