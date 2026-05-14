const fs = require('fs');
global.window = { fluxoData: require('./public/js/components/fluxoData.js') };
let code = fs.readFileSync('public/js/components/calculoTroco.js', 'utf8');
code += `
calculoTrocoModule.getStr = (id) => id === 'ct-b3' ? 'medio' : 'Não';
calculoTrocoModule.getNum = (id) => id === 'ct-b4' ? 4 : (id === 'ct-b10' ? 1 : 0);
calculoTrocoModule.renderResults = (res) => console.log(JSON.stringify(res, null, 2));
calculoTrocoModule.calculate();
`;
eval(code);
