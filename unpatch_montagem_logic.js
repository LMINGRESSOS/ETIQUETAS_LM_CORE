const fs = require('fs');

let content = fs.readFileSync('firebase/public/js/components/montagem.js', 'utf8');

// Undo 1. isLoaded flag
content = content.replace(
    /lbl\.box = boxId;\s*lbl\.isLoaded = true; \/\/ Impede exclusão\s*this\.scannedLabels\.push\(lbl\);/,
    `lbl.box = boxId; 
                            this.scannedLabels.push(lbl);`
);

// Undo 2. Prevent removing if isLoaded
content = content.replace(
    /const label = this\.scannedLabels\[index\];\s*if \(label\.isLoaded\) \{\s*alert\('Esta etiqueta já foi salva anteriormente e não pode ser removida por aqui\.'\);\s*return;\s*\}\s*this\.totalValue -= dashboard\.getLabelValue\(label\.note_type\);/,
    `const label = this.scannedLabels[index];
            this.totalValue -= dashboard.getLabelValue(label.note_type);`
);

// Undo 3. Revert HTML rendering of the label row
let oldHtmlRender = `                <tr style="animation: highlight 1s ease-out;">
                    <td><strong>#\${label.id}</strong>\${caixaBadge}<br><small class="text-muted" style="display: flex; align-items: center;">\${label.code} <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="cursor: pointer; margin-left: 4px; color: var(--primary);" onclick="app.copyToClipboard('\${label.code}')" title="Copiar código"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></small></td>
                    <td><strong>\${label.note_type}</strong></td>
                    <td>\${dashboard.formatCurrency(valor)}</td>
                    <td style="text-align: center;">
                        <button class="btn btn-error" style="padding: 0.3rem 0.6rem; font-size: 0.8rem;" onclick="montagem.removeLabel(\${label.id})" title="Remover da lista">❌</button>
                    </td>
                </tr>`;

content = content.replace(
    /const lockIcon = label\.isLoaded \? [\s\S]*?<\/tr>`/,
    oldHtmlRender
);

fs.writeFileSync('firebase/public/js/components/montagem.js', content);
console.log('unpatched montagem.js');
