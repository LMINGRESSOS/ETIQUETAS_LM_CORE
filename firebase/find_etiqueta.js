const fs = require('fs');

const oldHtml = fs.readFileSync('test1.html', 'utf8');

const match = oldHtml.match(/<div id="etiquetaView"[\s\S]*?<!-- Aba Usuarios -->/);
if (match) {
    console.log(match[0].substring(0, 500));
} else {
    console.log("Not found.");
}
