const XLSX = require('xlsx');

const workbook = XLSX.readFile('PLANILHA CALCULO DE TROCO.xlsx');
const worksheet = workbook.Sheets[workbook.SheetNames[0]];

const getCell = (col, row) => {
    const cell = worksheet[col + row];
    return cell ? (cell.f ? `Formula: =${cell.f} (Value: ${cell.v})` : cell.v) : 'EMPTY';
}

console.log("Inputs (Column B):");
for(let i=3; i<=15; i++) console.log(`B${i}: ${getCell('B', i)}`);

console.log("\nInputs (Column E):");
for(let i=3; i<=10; i++) console.log(`E${i}: ${getCell('E', i)}`);

console.log("\nVariables (Column K):");
for(let i=3; i<=15; i++) console.log(`K${i}: ${getCell('K', i)}`);

console.log("\nOutputs (Columns H, I, J, L, M):");
for(let i=3; i<=11; i++) {
    console.log(`Row ${i} - Type: ${getCell('G', i)} | Mín: ${getCell('H', i)} | Qtd Ideal: ${getCell('I', i)} | Qtd Arredondada: ${getCell('J', i)} | Mín R$: ${getCell('L', i)} | Ideal R$: ${getCell('M', i)}`);
}
