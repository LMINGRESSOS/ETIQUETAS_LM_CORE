const fs = require('fs');
let c = fs.readFileSync('public/js/components/desmontagem.js', 'utf8');

c = c.replace(/if \(typeSummaryHtml\) \{\r?\n\s*html \+= `\r?\n\s*<tr class="row-sub-item"[\s\S]*?\}\r?\n\r?\n\s*if \(labelCount > 0\) \{\r?\n\s*allItems\.forEach\(item => \{\r?\n\s*html \+= `[\s\S]*?\}\);\r?\n\s*\}/,
`if (typeSummaryHtml) {
                    html += \`
                        <tr class="row-sub-item-header">
                            <td colspan="6" style="padding: 1.5rem; background-color: var(--bg-card); border-bottom: 1px solid var(--border-color);">
                                <div style="margin-bottom: 1rem;">
                                    <span style="display: block; font-size: 0.85rem; color: var(--text-muted); margin-bottom: 0.5rem; font-weight: 500;">Quantidade por Tipo:</span>
                                    <div style="display: flex; flex-wrap: wrap; gap: 0.5rem;">
                                        \${typeSummaryHtml}
                                    </div>
                                </div>
                            </td>
                        </tr>
                    \`;
                }

                if (labelCount > 0) {
                    allItems.forEach(item => {
                        const copyBtnHtml = \`
                            <button class="btn btn-icon" style="padding: 0; margin-left: 0.5rem; background: transparent; color: var(--text-muted);" 
                                onclick="event.stopPropagation(); app.copyToClipboard('\${item.code}')" title="Copiar código longo">
                                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                            </button>
                        \`;

                        html += \`
                            <tr class="row-sub-item" style="background-color: var(--bg-secondary);">
                                <td colspan="2" style="padding-left: 2rem; color: var(--text-secondary);">
                                    <span style="color: var(--text-muted); font-size: 0.85rem; margin-right: 0.5rem;">↳</span>
                                    <strong>#\${item.actualId}</strong> 
                                    <span style="color: var(--text-muted); font-size: 0.85rem;">(\${item.code === '-' ? '-' : item.code})</span>
                                    \${item.code !== '-' ? copyBtnHtml : ''}
                                </td>
                                <td><strong>\${item.noteType}</strong></td>
                                <td style="color: var(--text-secondary);">\${dashboard.formatCurrency(item.valor)}</td>
                                <td colspan="2"></td>
                            </tr>
                        \`;
                    });
                }`);

fs.writeFileSync('public/js/components/desmontagem.js', c);
console.log("Fixed layout!");
