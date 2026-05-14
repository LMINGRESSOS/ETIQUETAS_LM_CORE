const fs = require('fs');
let code = fs.readFileSync('firebase/public/js/components/montagem.js', 'utf8');

// 1. In _cleanup(), add this.looseChangeByBox = {};
code = code.replace(
    /this\.editingEventParameters = null;/,
    "this.editingEventParameters = null;\n        this.looseChangeByBox = {};"
);

// 2. Add renderLooseChangeInputs and setLooseChange methods
const methods = `
    renderLooseChangeInputs() {
        const container = document.getElementById('montagemLooseChangeInputs');
        if (!container) return;
        let html = '';
        const currentBoxes = this.boxCount >= 0 ? this.boxCount + 1 : 1;
        for (let i = 1; i <= currentBoxes; i++) {
            const val = (this.looseChangeByBox && this.looseChangeByBox[i]) ? this.looseChangeByBox[i] : '';
            html += \`
                <div class="input-group" style="margin: 0;">
                    <label style="font-size: 0.8rem; margin-bottom: 2px;">📦 Caixa \${i}</label>
                    <input type="number" class="form-control" value="\${val}" step="0.01" min="0" placeholder="0.00" style="padding: 0.3rem;" oninput="montagem.setLooseChange(\${i}, this.value)">
                </div>
            \`;
        }
        container.innerHTML = html;
    },

    setLooseChange(boxNumber, value) {
        this.looseChangeByBox = this.looseChangeByBox || {};
        this.looseChangeByBox[boxNumber] = parseFloat(value) || 0;
        
        // Atualizar o total sem redesenhar a tabela inteira para não perder o foco
        let totalLooseChange = Object.values(this.looseChangeByBox).reduce((a, b) => a + (parseFloat(b) || 0), 0);
        const finalTotal = this.totalValue + totalLooseChange;
        const el = document.getElementById('montagemTotalValue');
        if (el) el.textContent = dashboard.formatCurrency(finalTotal);
    },
`;

code = code.replace(
    /updateTable\(\) \{/,
    methods + "\n    updateTable() {"
);

// 3. Update updateTable() loose change calculation
code = code.replace(
    /const avulsoInput = document\.getElementById\('montagemTrocoAvulso'\);\s*const avulsoValue = avulsoInput \? parseFloat\(avulsoInput\.value\) \|\| 0 : 0;\s*const finalTotal = this\.totalValue \+ avulsoValue;/,
    `let totalLooseChange = 0;
        if (this.looseChangeByBox) {
            totalLooseChange = Object.values(this.looseChangeByBox).reduce((a, b) => a + (parseFloat(b) || 0), 0);
        }
        const finalTotal = this.totalValue + totalLooseChange;`
);

// 4. Update abrirCaixa()
code = code.replace(
    /this\.boxCount--;\s*this\.updateTable\(\);/,
    `this.boxCount--;
        if (this.looseChangeByBox && this.looseChangeByBox[this.boxCount + 2]) {
            delete this.looseChangeByBox[this.boxCount + 2];
        }
        this.updateTable();
        this.renderLooseChangeInputs();`
);

// 5. Update fecharCaixa()
code = code.replace(
    /this\.boxCount\+\+;\s*this\.updateTable\(\);/,
    `this.boxCount++;
        this.updateTable();
        this.renderLooseChangeInputs();`
);

// 6. Update startSpecific() to also call renderLooseChangeInputs
code = code.replace(
    /this\.updateTable\(\);\s*this\.initScanner\(\);/,
    `this.updateTable();
        this.renderLooseChangeInputs();
        this.initScanner();`
);

// 7. Update editAssembly to populate looseChangeByBox
code = code.replace(
    /document\.getElementById\('montagemTrocoAvulso'\)\.value = a\.loose_change \|\| '';/,
    `const parsedBoxData = a.box_data ? JSON.parse(a.box_data) : [];
                this.looseChangeByBox = {};
                parsedBoxData.forEach(b => {
                    if (b.loose_change) {
                        this.looseChangeByBox[b.box] = parseFloat(b.loose_change) || 0;
                    }
                });
                if (a.loose_change > 0 && Object.keys(this.looseChangeByBox).length === 0) {
                    this.looseChangeByBox[1] = parseFloat(a.loose_change);
                }
                this.renderLooseChangeInputs();`
);

// 8. Update save() logic
code = code.replace(
    /const avulsoInput = document\.getElementById\('montagemTrocoAvulso'\);\s*const loose_change = avulsoInput \? parseFloat\(avulsoInput\.value\) \|\| 0 : 0;/,
    `let loose_change = 0;
        if (this.looseChangeByBox) {
            loose_change = Object.values(this.looseChangeByBox).reduce((a, b) => a + (parseFloat(b) || 0), 0);
        }`
);

// 9. Update finalBoxData generation in save()
code = code.replace(
    /let finalBoxData = \[\.\.\.boxData\];\s*if \(openBoxTotal > 0\) \{\s*finalBoxCount\+\+;\s*finalBoxData\.push\(\{ box: finalBoxCount, subtotal: openBoxTotal \}\);\s*\}/,
    `let finalBoxData = [];
        for (let i = 1; i <= finalBoxCount; i++) {
            const b = boxData.find(x => x.box === i);
            finalBoxData.push({
                box: i,
                subtotal: (b ? b.subtotal : 0) + (this.looseChangeByBox[i] || 0),
                loose_change: this.looseChangeByBox[i] || 0
            });
        }
        const openBoxNum = finalBoxCount + 1;
        const openBoxLoose = this.looseChangeByBox ? (this.looseChangeByBox[openBoxNum] || 0) : 0;
        if (openBoxTotal > 0 || openBoxLoose > 0) {
            finalBoxCount++;
            finalBoxData.push({
                box: openBoxNum,
                subtotal: openBoxTotal + openBoxLoose,
                loose_change: openBoxLoose
            });
        }`
);

fs.writeFileSync('firebase/public/js/components/montagem.js', code);
console.log('patched');
