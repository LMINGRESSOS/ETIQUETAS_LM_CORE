const fs = require('fs');

let js = fs.readFileSync('public/js/app.js', 'utf8');

js = js.replace(/const validViews = \[([\s\S]*?)\];/, function(match, p1) {
    if (!p1.includes('extratoFinanceiro')) {
        return `const validViews = [${p1},'extratoFinanceiro'];`;
    }
    return match;
});

js = js.replace(/fluxo:\s*'Fluxo Financeiro',/, "fluxo: 'Fluxo Financeiro',\n            extratoFinanceiro: 'Extrato Financeiro',");

fs.writeFileSync('public/js/app.js', js);
console.log('app.js patched');
