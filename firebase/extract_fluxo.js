const XLSX = require('xlsx');
const fs = require('fs');

const workbook = XLSX.readFile('../PLANILHA CALCULO DE TROCO.xlsx');
const worksheet = workbook.Sheets[workbook.SheetNames[0]];
const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

const fluxoData = [];
for (let i = 3; i <= 153; i++) {
    const row = data[i];
    if (row && row.length >= 18) {
        const rowData = row.slice(18, 67);
        const cleanedRow = rowData.map(v => v === undefined ? null : v);
        fluxoData.push(cleanedRow);
    }
}

const fileContent = `const fluxoData = ${JSON.stringify(fluxoData, null, 2)};\n\nif (typeof module !== 'undefined') module.exports = fluxoData;`;
fs.writeFileSync('public/js/components/fluxoData.js', fileContent);
console.log("Fluxo data saved to public/js/components/fluxoData.js");
