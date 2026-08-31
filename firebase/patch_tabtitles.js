const fs = require('fs');
let js = fs.readFileSync('public/js/app.js', 'utf8');
js = js.replace(/fluxo:\s*'Fluxo',/, "fluxo: 'Fluxo',\n            extratoFinanceiro: 'Extrato Financeiro',");
fs.writeFileSync('public/js/app.js', js);
console.log('patched tabTitles');
