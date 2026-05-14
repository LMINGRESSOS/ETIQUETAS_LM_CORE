const XLSX = require('xlsx');
const fs = require('fs');

const workbook = XLSX.readFile('PLANILHA CALCULO DE TROCO.xlsx');
let output = '';

workbook.SheetNames.forEach(sheetName => {
    output += `\n--- Sheet: ${sheetName} ---\n`;
    const worksheet = workbook.Sheets[sheetName];
    
    // Get all formulas
    output += "\nFormulas:\n";
    for (const cellAddress in worksheet) {
        if (cellAddress[0] === '!') continue;
        const cell = worksheet[cellAddress];
        if (cell && cell.f) {
            output += `Cell ${cellAddress}: Formula: =${cell.f} | Value: ${cell.v}\n`;
        }
    }

    // Convert sheet to JSON array (including header)
    output += "\nData layout:\n";
    const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
    data.forEach((row, rowIndex) => {
        if (row.length > 0) {
            output += `Row ${rowIndex + 1}: ${JSON.stringify(row)}\n`;
        }
    });
});

fs.writeFileSync('planilha_analysis.txt', output);
console.log('Analysis saved to planilha_analysis.txt');
