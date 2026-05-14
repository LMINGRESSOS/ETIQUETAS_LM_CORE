const fs = require('fs');
let f = fs.readFileSync('public/js/components/fluxoData.js', 'utf8');
f += "\nif (typeof window !== 'undefined') window.fluxoData = fluxoData;\n";
fs.writeFileSync('public/js/components/fluxoData.js', f);
