const fs = require('fs');
let c = fs.readFileSync('public/js/components/desmontagem.js', 'utf8');

c = c.replace(/if \(typeSummaryHtml\) \{\r?\n\s*html \+= `\r?\n\s*<tr class="row-sub-item-header"[\s\S]*?\}\r?\n\r?\n\s*if \(labelCount > 0\) \{\r?\n\s*allItems\.forEach\(item => \{\r?\n\s*const copyBtnHtml[\s\S]*?\}\);\r?\n\s*\}/,
`if (typeSummaryHtml) {
                    html += \`
                        <tr class="row-sub-item" style="background-color: var(--bg-surface);">
                            <td colspan="6" style="padding: 0.5rem 1rem;">
                                <div style="margin-bottom:0.3rem;"><strong style="font-size:0.85rem; color:var(--text-muted);">Quantidade por Tipo:</strong></div>
                                \${typeSummaryHtml}
                            </td>
                        </tr>
                    \`;
                }

                if (labelCount > 0) {
                    allItems.forEach(item => {
                        html += \`
                            <tr class="row-sub-item" style="background-color: var(--bg-secondary);">
                                <td colspan="2"><span style="display:inline-block; width: 1.5rem; text-align: right; margin-right: 0.5rem; color: var(--text-muted);">↳</span><strong>#\${item.actualId}</strong> <small class="text-muted">(\${item.code === '-' ? '-' : item.code}) <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="cursor: pointer; margin-left: 4px; color: var(--primary-color); vertical-align: middle;" onclick="app.copyToClipboard('\${item.code}')" title="Copiar código"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></small></td>
                                <td><strong>\${item.noteType}</strong></td>
                                <td></td> <!-- Coluna Troco Avulso fica vazia -->
                                <td style="color: var(--text-muted);">\${dashboard.formatCurrency(item.valor)}</td>
                                <td></td> <!-- Coluna Ações fica vazia -->
                            </tr>
                        \`;
                    });
                }`);

fs.writeFileSync('public/js/components/desmontagem.js', c);
console.log("Restored montagem layout to desmontagem!");
