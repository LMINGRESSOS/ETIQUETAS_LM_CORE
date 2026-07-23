const fs = require('fs');

// ====== MONTAGEM ======
let m = fs.readFileSync('js/components/montagem.js', 'utf8');

m = m.replace(/<td colspan="8"/g, '<td colspan="9"');

m = m.replace(
    /const statusHtml = isConcluded\s*\n\s*\?\s*`\$\{labelCount\} etiquetas`\s*\n\s*:\s*`<span style="color: var\(--warning-color\); font-weight: 600;">⏳ Aguardando Montagem<\/span>`;/g,
    `const statusHtml = isConcluded \n                ? '<span style="color: var(--success-color); font-weight: 600;">✔️ Concluído</span>' \n                : '<span style="color: var(--warning-color); font-weight: 600;">⏳ Aguardando</span>';`
);

m = m.replace(
    /<td>\$\{utils\.formatDateTime\(a\.created_at\)\}<\/td>\s*\n\s*<td><strong>\$\{a\.event_name\}<\/strong><br><small class="text-muted" style="color: var\(--primary\);">\$\{a\.client_name \|\| 'Não vinculado'\}<\/small><\/td>\s*\n\s*<td>\$\{a\.created_by_username \|\| '-'\}<\/td>\s*\n\s*<td>\$\{statusHtml\}<\/td>\s*\n\s*<td>📦 \$\{boxes\}<\/td>\s*\n\s*<td>📷 \$\{a\.photo_count \|\| 0\}<\/td>\s*\n\s*<td style="color: var\(--success-color\); font-weight: bold;">\$\{dashboard\.formatCurrency\(a\.total_value\)\}<\/td>/g,
    `<td>\${utils.formatDateTime(a.created_at).replace(' ', '<br>')}</td>\n                    <td><strong>\${a.event_name}</strong><br><small class="text-muted" style="color: var(--primary);">\${a.client_name || 'Não vinculado'}</small></td>\n                    <td>\${a.created_by_username || '-'}</td>\n                    <td>\${labelCount}</td>\n                    <td>📦 \${boxes}</td>\n                    <td>📷 \${a.photo_count || 0}</td>\n                    <td style="color: var(--success-color); font-weight: bold;">\${dashboard.formatCurrency(a.total_value)}</td>\n                    <td>\${statusHtml}</td>`
);

fs.writeFileSync('js/components/montagem.js', m);

// ====== DESMONTAGEM ======
let d = fs.readFileSync('js/components/desmontagem.js', 'utf8');

d = d.replace(/<td colspan="6"/g, '<td colspan="7"');

d = d.replace(
    /<td>\$\{utils\.formatDateTime\(d\.created_at\)\}<\/td>\s*\n\s*<td><strong>\$\{d\.event_name\}<\/strong><br><small class="text-muted">\$\{d\.client_name \|\| 'Não vinculado'\}<\/small><\/td>\s*\n\s*<td style="color: var\(--text-muted\);">\$\{labelCount\} etiquetas<\/td>\s*\n\s*<td style="color: var\(--primary\); font-weight: bold;">\$\{dashboard\.formatCurrency\(d\.total_value_to_disassemble\)\}<\/td>\s*\n\s*<td>\$\{statusBadge\}<\/td>/g,
    `<td>\${utils.formatDateTime(d.created_at).replace(' ', '<br>')}</td>\n                        <td><strong>\${d.event_name}</strong><br><small class="text-muted">\${d.client_name || 'Não vinculado'}</small></td>\n                        <td style="color: var(--text-muted);">\${labelCount}</td>\n                        <td>\${d.created_by_username || '-'}</td>\n                        <td style="color: var(--primary); font-weight: bold;">\${dashboard.formatCurrency(d.total_value_to_disassemble)}</td>\n                        <td>\${statusBadge}</td>`
);

d = d.replace(
    /<td>\$\{utils\.formatDateTime\(d\.created_at\)\}<\/td>\s*\n\s*<td>\s*\n\s*<div style="display: flex; align-items: center; justify-content: space-between;">\s*\n\s*<div>\s*\n\s*<strong>\$\{d\.event_name\}<\/strong><br><small class="text-muted">\$\{d\.client_name \|\| 'Não vinculado'\}<\/small>\s*\n\s*<\/div>\s*\n\s*<\/div>\s*\n\s*<\/td>\s*\n\s*<td style="color: var\(--text-muted\);">\$\{labelCount\} etiquetas<\/td>\s*\n\s*<td style="color: var\(--primary\); font-weight: bold;">\$\{dashboard\.formatCurrency\(d\.total_value_to_disassemble\)\}<\/td>\s*\n\s*<td>\$\{statusLabel\}\$\{missingWarning\}<\/td>/g,
    `<td>\${utils.formatDateTime(d.created_at).replace(' ', '<br>')}</td>\n                    <td>\n                        <div style="display: flex; align-items: center; justify-content: space-between;">\n                            <div>\n                                <strong>\${d.event_name}</strong><br><small class="text-muted">\${d.client_name || 'Não vinculado'}</small>\n                            </div>\n                        </div>\n                    </td>\n                    <td style="color: var(--text-muted);">\${labelCount}</td>\n                    <td>\${d.created_by_username || '-'}</td>\n                    <td style="color: var(--primary); font-weight: bold;">\${dashboard.formatCurrency(d.total_value_to_disassemble)}</td>\n                    <td>\${statusLabel}\${missingWarning}</td>`
);

fs.writeFileSync('js/components/desmontagem.js', d);

console.log('Columns and breaks updated.');
