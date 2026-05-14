const XLSX = require('xlsx');

function getExcelValue(b3, b4, b5, b10, b11, b12, b13, b14) {
    const wb = XLSX.readFile('../PLANILHA CALCULO DE TROCO.xlsx');
    const ws = wb.Sheets[wb.SheetNames[0]];

    ws['B3'] = { t: 's', v: b3 };
    ws['B4'] = { t: 'n', v: b4 };
    ws['B5'] = { t: 'n', v: b5 };
    ws['B10'] = { t: 'n', v: b10 };
    ws['B11'] = { t: 'n', v: b11 };
    ws['B12'] = { t: 'n', v: b12 };
    ws['B13'] = { t: 'n', v: b13 };
    ws['B14'] = { t: 'n', v: b14 };

    // xlsx doesn't recalculate formulas automatically.
    // I need a way to evaluate the formula, or read the spreadsheet again after saving?
    // Wait, Excel doesn't run in Node. I need to use ExcelJS if it supports formula computation, 
    // or just re-implement it correctly by looking at the spreadsheet.
}
console.log("Ready");
