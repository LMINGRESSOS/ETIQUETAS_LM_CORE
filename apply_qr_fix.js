const fs = require('fs');

function applyFixes() {
    const montagemPath = 'firebase/public/js/components/montagem.js';
    const desmontagemPath = 'firebase/public/js/components/desmontagem.js';
    const labelEditorPath = 'firebase/public/js/components/labelEditor.js';
    
    let montagem = fs.readFileSync(montagemPath, 'utf8');
    let desmontagem = fs.readFileSync(desmontagemPath, 'utf8');
    let labelEditor = fs.readFileSync(labelEditorPath, 'utf8');
    
    // 1. Fix onScanSuccess in montagem.js
    montagem = montagem.replace(
        /async onScanSuccess\(decodedText,\s*isQR\s*=\s*false\)\s*\{\s*if\s*\(!this\.isScanning\)\s*return;\s*const rawCodes\s*=\s*decodedText\.split\(\',\'\)\.map\(c => c\.trim\(\)\)\.filter\(c => c\.length > 0\);\s*if\s*\(rawCodes\.length\s*===\s*0\)\s*return;\s*for\s*\(const code of rawCodes\)\s*\{/,
        `async onScanSuccess(decodedText, isQR = false) {
        if (!this.isScanning) return;

        let actuallyScanned = isQR;
        let finalCode = decodedText.trim();
        if (decodedText.includes(',')) {
            actuallyScanned = true;
            finalCode = decodedText.split(',')[0].trim();
        } else {
            actuallyScanned = false; // Forced based on user request (no comma = typed)
        }

        if (!finalCode) return;
        const rawCodes = [finalCode];

        for (const code of rawCodes) {
            isQR = actuallyScanned; // Update variable used inside loop`
    );

    // 2. Fix onScanSuccess in desmontagem.js
    desmontagem = desmontagem.replace(
        /async onScanSuccess\(decodedText\)\s*\{\s*if\s*\(!this\.isScanning\)\s*return;\s*const rawCodes\s*=\s*decodedText\.split\(\',\'\)\.map\(c => c\.trim\(\)\)\.filter\(c => c\.length > 0\);\s*if\s*\(rawCodes\.length\s*===\s*0\)\s*return;\s*for\s*\(const code of rawCodes\)\s*\{/,
        `async onScanSuccess(decodedText) {
        if (!this.isScanning) return;

        let actuallyScanned = false;
        let finalCode = decodedText.trim();
        if (decodedText.includes(',')) {
            actuallyScanned = true;
            finalCode = decodedText.split(',')[0].trim();
        }

        if (!finalCode) return;
        const rawCodes = [finalCode];

        for (const code of rawCodes) {
            const isQR = actuallyScanned; // Create isQR variable for the loop`
    );

    // 3. Add @page { margin: 0; } to ALL print windows in montagem.js
    montagem = montagem.replace(/@media print\s*\{\s*body/g, "@media print { \n                            @page { margin: 0; }\n                            body");
    montagem = montagem.replace(/@media print\s*\{\s*setTimeout/g, "@media print { \n                            @page { margin: 0; }\n                            setTimeout"); // Fallback for some windows without body rule
    
    // 4. Add @page { margin: 0; } to ALL print windows in desmontagem.js
    desmontagem = desmontagem.replace(/@media print\s*\{\s*body/g, "@media print { \n                            @page { margin: 0; }\n                            body");
    
    // 5. Add @page { margin: 0; } to ALL print windows in labelEditor.js
    labelEditor = labelEditor.replace(/@media print\s*\{\s*body/g, "@media print { \n                            @page { margin: 0; }\n                            body");

    fs.writeFileSync(montagemPath, montagem);
    fs.writeFileSync(desmontagemPath, desmontagem);
    fs.writeFileSync(labelEditorPath, labelEditor);
    
    console.log("Fixes applied.");
}

applyFixes();
