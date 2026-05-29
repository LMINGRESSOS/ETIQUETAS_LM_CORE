const fs = require('fs');

let montagemFile = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/montagem.js';
let mContent = fs.readFileSync(montagemFile, 'utf8');

// 1. In updateTable (active session)
const targetUpdateTable = `                let html = '';
                boxData.forEach(b => {
                    html += \`<div style="background: var(--bg-surface); padding: 0.4rem 0.8rem; border-radius: 4px; border-left: 3px solid var(--primary);">📦 <strong>Caixa \${b.box}</strong>: <span style="color: var(--success-color); font-weight: bold;">\${dashboard.formatCurrency(b.subtotal)}</span></div>\`;
                });
                if (openBoxTotal > 0 || this.scannedLabels.length > 0) {
                    html += \`<div style="background: var(--bg-surface); padding: 0.4rem 0.8rem; border-radius: 4px; border-left: 3px solid var(--warning-color);">ðŸâ€ â€ž <strong>Caixa \${this.boxCount + 1} (Aberta)</strong>: <span style="color: var(--success-color); font-weight: bold;">\${dashboard.formatCurrency(openBoxTotal)}</span></div>\`;
                }
                boxContainer.innerHTML = html;`;

const replacementUpdateTable = `                let html = '';
                if (openBoxTotal > 0 || this.scannedLabels.length > 0) {
                    html += \`<div style="background: var(--bg-surface); padding: 0.4rem 0.8rem; border-radius: 4px; border-left: 3px solid var(--warning-color);">ðŸâ€ â€ž <strong>Caixa \${this.boxCount + 1} (Aberta)</strong>: <span style="color: var(--success-color); font-weight: bold;">\${dashboard.formatCurrency(openBoxTotal)}</span></div>\`;
                }
                [...boxData].reverse().forEach(b => {
                    html += \`<div style="background: var(--bg-surface); padding: 0.4rem 0.8rem; border-radius: 4px; border-left: 3px solid var(--primary);">📦 <strong>Caixa \${b.box}</strong>: <span style="color: var(--success-color); font-weight: bold;">\${dashboard.formatCurrency(b.subtotal)}</span></div>\`;
                });
                boxContainer.innerHTML = html;`;

mContent = mContent.replace(targetUpdateTable, replacementUpdateTable);

// 2. In renderAssemblies (history table expansion)
const targetHistory = `                            boxDataArray.forEach(b => {
                                const isActive = activeBoxFilter === b.box;
                                const boxLabelCount = allItems.filter(i => i.boxId === b.box).length;
                                boxesHtml += \`<div onclick="event.stopPropagation(); montagem.filterByBox(\${a.id}, \${b.box})" style="display:inline-block; margin-right:0.5rem; margin-top:0.3rem; background: \${isActive ? 'var(--primary)' : 'var(--bg-card)'}; color: \${isActive ? '#fff' : 'var(--text-primary)'}; padding: 0.3rem 0.7rem; border-radius:6px; border-left:3px solid \${isActive ? '#fff' : 'var(--primary)'}; font-size:0.85rem; cursor:pointer; transition: all 0.15s ease; border: 1px solid \${isActive ? 'var(--primary)' : 'var(--border-color)'};">📦 <strong>Caixa \${b.box}</strong>: <span style="font-weight:bold;">\${dashboard.formatCurrency(b.subtotal)}</span> <span style="opacity:0.7;">(\${boxLabelCount})</span></div>\`;
                            });`;

const replacementHistory = `                            [...boxDataArray].reverse().forEach(b => {
                                const isActive = activeBoxFilter === b.box;
                                const boxLabelCount = allItems.filter(i => i.boxId === b.box).length;
                                boxesHtml += \`<div onclick="event.stopPropagation(); montagem.filterByBox(\${a.id}, \${b.box})" style="display:inline-block; margin-right:0.5rem; margin-top:0.3rem; background: \${isActive ? 'var(--primary)' : 'var(--bg-card)'}; color: \${isActive ? '#fff' : 'var(--text-primary)'}; padding: 0.3rem 0.7rem; border-radius:6px; border-left:3px solid \${isActive ? '#fff' : 'var(--primary)'}; font-size:0.85rem; cursor:pointer; transition: all 0.15s ease; border: 1px solid \${isActive ? 'var(--primary)' : 'var(--border-color)'};">📦 <strong>Caixa \${b.box}</strong>: <span style="font-weight:bold;">\${dashboard.formatCurrency(b.subtotal)}</span> <span style="opacity:0.7;">(\${boxLabelCount})</span></div>\`;
                            });`;

mContent = mContent.replace(targetHistory, replacementHistory);

fs.writeFileSync(montagemFile, mContent);
console.log('Patched montagem.js boxes reversed');
