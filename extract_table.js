const XLSX = require('xlsx');

const workbook = XLSX.readFile('PLANILHA CALCULO DE TROCO.xlsx');
const worksheet = workbook.Sheets[workbook.SheetNames[0]];

const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

// S is column 18, BO is column 66
// Row 4 is index 3
for (let i = 3; i < 10; i++) {
    const row = data[i];
    if (row) {
        console.log(`Row ${i+1}:`, row.slice(18, 25).join(' | ')); // Just print the first few columns of the lookup table
    }
}
