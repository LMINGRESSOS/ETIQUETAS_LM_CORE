const fs = require('fs');

let c = fs.readFileSync('firebase/public/js/components/desmontagem.js', 'utf8');

c = c.replace(/(\s+if \(labelCount > 0\) \{[\s\S]*?\}\s*\n)(\s+\}\s*\n\s+\}\);\s*\n\s+tbody\.innerHTML = html;)/, `$1                if (d.loose_change && parseFloat(d.loose_change) > 0) {
                    html += \`
                        <tr class="row-sub-item" style="background-color: var(--bg-secondary);">
                            <td colspan="2"><span style="display:inline-block; width: 1.5rem; text-align: right; margin-right: 0.5rem; color: var(--warning-color);">&#8627;</span><strong>Troco Avulso</strong></td>
                            <td><strong>Avulso</strong></td>
                            <td></td>
                            <td style="color: var(--warning-color); font-weight: bold;">\${dashboard.formatCurrency(parseFloat(d.loose_change))}</td>
                            <td></td><td></td>
                        </tr>
                    \`;
                }

                if (labelCount === 0 && (!d.loose_change || parseFloat(d.loose_change) === 0)) {
                    html += \`
                        <tr class="row-sub-item" style="background-color: var(--bg-secondary);">
                            <td colspan="7" class="text-center text-muted" style="padding: 1rem;">Nenhum item salvo nesta desmontagem.</td>
                        </tr>
                    \`;
                }
$2`);

c = c.replace(
    `const typeSummaryHtml = this._renderTypeSummary(allItems, d.id, activeTypeFilter);`,
    `let typeSummaryHtml = this._renderTypeSummary(allItems, d.id, activeTypeFilter);
                if (d.loose_change && parseFloat(d.loose_change) > 0) {
                    const lcVal = parseFloat(d.loose_change);
                    typeSummaryHtml += \`<div style="display:inline-flex; align-items:center; gap:0.4rem; margin-right:1rem; margin-top:0.3rem; background: var(--bg-card); color: var(--text-primary); padding: 0.3rem 0.7rem; border-radius:6px; border: 1px solid var(--warning-color); border-left:3px solid var(--warning-color); font-size:0.85rem;">
                        <strong>Avulso</strong>
                        <span style="color:var(--text-muted);">&bull;</span>
                        <span style="color:var(--warning-color); font-weight:600;">\${dashboard.formatCurrency(lcVal)}</span>
                    </div>\`;
                }`
);

fs.writeFileSync('firebase/public/js/components/desmontagem.js', c);
