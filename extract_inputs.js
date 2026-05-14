const XLSX = require('xlsx');

const workbook = XLSX.readFile('PLANILHA CALCULO DE TROCO.xlsx');
const worksheet = workbook.Sheets[workbook.SheetNames[0]];

const getCell = (col, row) => {
    const cell = worksheet[col + row];
    return cell ? cell.v : 'EMPTY';
}

console.log("Inputs Layout:");
for(let i=3; i<=15; i++) console.log(`A${i}: ${getCell('A', i)} | B${i}: ${getCell('B', i)}`);
