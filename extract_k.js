const XLSX = require('xlsx');

const workbook = XLSX.readFile('PLANILHA CALCULO DE TROCO.xlsx');
const worksheet = workbook.Sheets[workbook.SheetNames[0]];

const getCell = (col, row) => {
    const cell = worksheet[col + row];
    return cell ? (cell.f ? `Formula: =${cell.f} (Value: ${cell.v})` : cell.v) : 'EMPTY';
}

console.log("\nVariables (Column K):");
for(let i=1; i<=20; i++) console.log(`K${i}: ${getCell('K', i)}`);
