const fs = require('fs');

const indexHtmlPath = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/index.html';
let indexContent = fs.readFileSync(indexHtmlPath, 'utf8');

indexContent = indexContent.replace(
    '<strong>Evento:</strong> <span id="montagemEventName" style="color: var(--primary); font-weight: bold;"></span>',
    '<strong>Evento:</strong> <span id="montagemEventName" style="color: var(--primary); font-weight: bold;"></span><span id="montagemTotalPrevisto" style="color: #888; font-size: 0.85rem; margin-left: 0.5rem;"></span>'
);

indexContent = indexContent.replace(
    '<strong style="margin-left: 1rem;">Total:</strong>',
    '<strong style="margin-left: 1rem;">Montado:</strong>'
);

fs.writeFileSync(indexHtmlPath, indexContent);

const montagemJsPath = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/montagem.js';
let mContent = fs.readFileSync(montagemJsPath, 'utf8');

// Replace `? Meta Atingida!` to `✅ Meta Atingida!`
mContent = mContent.replace(
    "icone = '?';\n                statusText = 'Meta Atingida!';",
    "icone = '✅';\n                statusText = 'Meta Atingida!';"
);

// Replace `?? Passou ...` to `🔵 Passou ...`
mContent = mContent.replace(
    "icone = '??';",
    "icone = '🔵';"
);

// Update colors for montagemTotalValue dynamically
const colorLogic = `
        const totalSpan = document.getElementById('montagemMetaTotal');
        if (totalSpan) {
            totalSpan.textContent = \`Previsto: \${dashboard.formatCurrency(totalPrevisto)}\`;
        }

        const previstoTopSpan = document.getElementById('montagemTotalPrevisto');
        if (previstoTopSpan) {
            previstoTopSpan.textContent = totalPrevisto > 0 ? \`(Previsto: \${dashboard.formatCurrency(totalPrevisto)})\` : '';
        }

        const totalObtido = this.scannedLabels.reduce((sum, l) => sum + dashboard.getLabelValue(l.note_type), 0) + trocoAvulsoValor;
        
        const montagemTotalValueEl = document.getElementById('montagemTotalValue');
        if (montagemTotalValueEl) {
            if (totalPrevisto > 0) {
                if (totalObtido < totalPrevisto) {
                    montagemTotalValueEl.style.color = '#e74c3c'; // red
                } else if (totalObtido === totalPrevisto) {
                    montagemTotalValueEl.style.color = '#2ecc71'; // green
                } else {
                    montagemTotalValueEl.style.color = '#3498db'; // blue
                }
            } else {
                montagemTotalValueEl.style.color = 'var(--success-color)';
            }
        }
`;

mContent = mContent.replace(
    `        const totalSpan = document.getElementById('montagemMetaTotal');
        if (totalSpan) {
            totalSpan.textContent = \`Previsto: \${dashboard.formatCurrency(totalPrevisto)}\`;
        }`,
    colorLogic
);

fs.writeFileSync(montagemJsPath, mContent);

// Add API patch to labels.routes.js for fixing null labels
const labelsJsPath = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/functions/routes/labels.routes.js';
let lContent = fs.readFileSync(labelsJsPath, 'utf8');
const fixRoute = `
// Rota oculta para arrumar labels com status nulo
router.get('/fix-null', async (req, res) => {
    try {
        const result = await db.run("UPDATE labels SET status = 'aguardando' WHERE status IS NULL");
        res.json({ message: 'Fix completo', updated: result.changes });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});
`;
if (!lContent.includes('/fix-null')) {
    lContent = lContent.replace("router.get('/:id', async (req, res) => {", fixRoute + "\nrouter.get('/:id', async (req, res) => {");
    fs.writeFileSync(labelsJsPath, lContent);
}

console.log('Patches applied successfully.');
