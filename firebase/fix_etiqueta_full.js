const fs = require('fs');

const oldHtml = fs.readFileSync('test1.html', 'utf16le');
const newHtml = fs.readFileSync('public/index.html', 'utf8');

// Extract etiquetaView
const etiquetaStart = oldHtml.indexOf('<div id="etiquetaView"');
const usersStart = oldHtml.indexOf('<div id="usersView"');
let etiquetaCode = '';
if (etiquetaStart !== -1 && usersStart !== -1) {
    etiquetaCode = oldHtml.substring(etiquetaStart, usersStart);
}

// Find empty etiquetaView in new html and replace it with the full one
const newEtiquetaStart = newHtml.indexOf('<div id="etiquetaView"');

let finalHtml = newHtml;
if (newEtiquetaStart !== -1 && etiquetaCode !== '') {
    // Replace from <div id="etiquetaView"... down to the next view
    const nextViewStart = newHtml.indexOf('<!-- Aba', newEtiquetaStart + 1) !== -1 ? newHtml.indexOf('<!-- Aba', newEtiquetaStart + 1) : newHtml.indexOf('<div id="', newEtiquetaStart + 20);
    
    if (nextViewStart !== -1) {
        const before = newHtml.substring(0, newEtiquetaStart);
        const after = newHtml.substring(nextViewStart);
        finalHtml = before + etiquetaCode + '\n' + after;
    }
}

// Fix mojibake in etiquetaCode
finalHtml = finalHtml.replace(/M├│dulo/g, 'Módulo');
finalHtml = finalHtml.replace(/C├│digo/g, 'Código');
finalHtml = finalHtml.replace(/A├º├Áes/g, 'Ações');
finalHtml = finalHtml.replace(/├│/g, 'ó');
finalHtml = finalHtml.replace(/├º├Á/g, 'çõ');
finalHtml = finalHtml.replace(/├│/g, 'ó');
finalHtml = finalHtml.replace(/├¡/g, 'í');
finalHtml = finalHtml.replace(/├¡/g, 'í');
finalHtml = finalHtml.replace(/├¡/g, 'í');
finalHtml = finalHtml.replace(/├¡/g, 'í');
finalHtml = finalHtml.replace(/├¡/g, 'í');
finalHtml = finalHtml.replace(/├¡/g, 'í');
finalHtml = finalHtml.replace(/├º/g, 'ç');
finalHtml = finalHtml.replace(/├ú/g, 'ã');
finalHtml = finalHtml.replace(/├á/g, 'à');
finalHtml = finalHtml.replace(/├é/g, 'É');
finalHtml = finalHtml.replace(/├¬/g, 'ê');
finalHtml = finalHtml.replace(/├í/g, 'á');

fs.writeFileSync('public/index.html', finalHtml, 'utf8');
console.log('Done replacing etiquetaView. Extracted length:', etiquetaCode.length);
