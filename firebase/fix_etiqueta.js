const fs = require('fs');

const oldHtml = fs.readFileSync('old_index.html', 'utf8');
const newHtml = fs.readFileSync('public/index.html', 'utf8');

// Extract etiquetaView from old_index.html
const etiquetaStart = oldHtml.indexOf('<div id="etiquetaView"');
const usersStart = oldHtml.indexOf('<div id="usersView"');
let etiquetaCode = '';
if (etiquetaStart !== -1 && usersStart !== -1) {
    etiquetaCode = oldHtml.substring(etiquetaStart, usersStart);
}

// Find empty etiquetaView in new html and replace it with the full one
const newEtiquetaStart = newHtml.indexOf('<div id="etiquetaView"');
const emptyEtiquetaEnd = newHtml.indexOf('<!-- Aba Etiqueta End -->') !== -1 
    ? newHtml.indexOf('<!-- Aba Etiqueta End -->') 
    : newHtml.indexOf('</div>\n      </div>', newEtiquetaStart) + 18;

// If we found it, let's just do a string replacement
let finalHtml = newHtml;
if (newEtiquetaStart !== -1 && etiquetaCode !== '') {
    // We will just replace everything between newEtiquetaStart and the next view (usersView)
    const newUsersStart = newHtml.indexOf('<div id="usersView"');
    if (newUsersStart !== -1) {
        const before = newHtml.substring(0, newEtiquetaStart);
        const after = newHtml.substring(newUsersStart);
        finalHtml = before + etiquetaCode + after;
    }
}

fs.writeFileSync('public/index.html', finalHtml, 'utf8');
console.log('Done replacing etiquetaView. Extracted length:', etiquetaCode.length);
