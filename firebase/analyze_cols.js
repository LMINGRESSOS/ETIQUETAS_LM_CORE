const XLSX = require('xlsx');
const wb = XLSX.readFile('../PLANILHA CALCULO DE TROCO.xlsx');
const ws = wb.Sheets[wb.SheetNames[0]];

// Row 3 - Moedas Miudas
for (let c of 'GHIJKLM') {
  const cell = ws[c + '3'];
  if (cell) {
    console.log(c + '3:', cell.f ? 'FORMULA: ' + cell.f + ' => VALUE: ' + cell.v : 'VALUE: ' + JSON.stringify(cell.v));
  } else {
    console.log(c + '3: EMPTY');
  }
}
