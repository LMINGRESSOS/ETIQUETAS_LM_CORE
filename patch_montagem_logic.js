const fs = require('fs');

let content = fs.readFileSync('firebase/public/js/components/montagem.js', 'utf8');

// 1. Add isLoaded flag when editing an assembly
content = content.replace(
    /lbl\.box = boxId;\s*this\.scannedLabels\.push\(lbl\);/,
    `lbl.box = boxId; 
                            lbl.isLoaded = true; // Impede exclusão
                            this.scannedLabels.push(lbl);`
);

// 2. Prevent removing if isLoaded
content = content.replace(
    /const label = this\.scannedLabels\[index\];\s*this\.totalValue -= dashboard\.getLabelValue\(label\.note_type\);/,
    `const label = this.scannedLabels[index];
            if (label.isLoaded) {
                alert('Esta etiqueta já foi salva anteriormente e não pode ser removida por aqui.');
                return;
            }
            this.totalValue -= dashboard.getLabelValue(label.note_type);`
);

// 3. Update the HTML rendering of the label row to match the lock logic
let oldHtmlRender = `<tr style="animation: highlight 1s ease-out;">
                    <td><strong>#\${label.id}</strong>\${caixaBadge}<br><small class="text-muted" style="display: flex; align-items: center;">\${label.code} <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="cursor: pointer; margin-left: 4px; color: var(--primary);" onclick="app.copyToClipboard('\${label.code}')" title="Copiar código"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></small></td>
                    <td><strong>\${label.note_type}</strong></td>
                    <td>\${dashboard.formatCurrency(valor)}</td>
                    <td style="text-align: center;">
                        <button class="btn btn-error" style="padding: 0.3rem 0.6rem; font-size: 0.8rem;" onclick="montagem.removeLabel(\${label.id})" title="Remover da lista">❌</button>
                    </td>
                </tr>`;

let newHtmlRender = `
            const lockIcon = label.isLoaded ? ' <span title="Já salva anteriormente">🔒</span>' : '';
            const btnHtml = label.isLoaded 
                ? '<button class="btn btn-secondary" style="padding: 0.3rem 0.6rem; font-size: 0.8rem; opacity: 0.5; cursor: not-allowed;" title="Não pode remover etiqueta já salva" disabled>❌</button>'
                : \`<button class="btn btn-error" style="padding: 0.3rem 0.6rem; font-size: 0.8rem;" onclick="montagem.removeLabel(\${label.id})" title="Remover da lista">❌</button>\`;
                
            html += \`
                <tr style="animation: highlight 1s ease-out; \${label.isLoaded ? 'opacity: 0.8; background: var(--bg-surface);' : ''}">
                    <td><strong>#\${label.id}</strong>\${caixaBadge}\${lockIcon}<br><small class="text-muted" style="display: flex; align-items: center;">\${label.code} <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="cursor: pointer; margin-left: 4px; color: var(--primary);" onclick="app.copyToClipboard('\${label.code}')" title="Copiar código"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></small></td>
                    <td><strong>\${label.note_type}</strong></td>
                    <td>\${dashboard.formatCurrency(valor)}</td>
                    <td style="text-align: center;">
                        \${btnHtml}
                    </td>
                </tr>\``;

content = content.replace(
    /html \+= `\s*<tr style="animation: highlight 1s ease-out;">[\s\S]*?<\/tr>\s*`;/,
    newHtmlRender
);

fs.writeFileSync('firebase/public/js/components/montagem.js', content);
console.log('patched montagem.js');
