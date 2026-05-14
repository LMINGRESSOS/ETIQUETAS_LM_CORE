const wb = require('xlsx').readFile('../PLANILHA CALCULO DE TROCO.xlsx');
const ws = wb.Sheets[wb.SheetNames[0]];
const cellI3 = ws['I3'];
console.log(cellI3.f);
