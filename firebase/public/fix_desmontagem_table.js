const fs = require('fs');

// DESMONTAGEM
let d = fs.readFileSync('js/components/desmontagem.js', 'utf8');

d = d.replace(
    /<td>\$\{utils\.formatDateTime\(d\.created_at\)\}<\/td>\s*\n\s*<td>\s*\n\s*<strong>\$\{d\.event_name\}<\/strong><br>\s*\n\s*<small class="text-muted" style="color: var\(--primary\);">\$\{d\.client_name \|\| 'N.o vinculado'\}<\/small>\s*\n\s*\$\{missingWarning\}\s*\n\s*<\/td>\s*\n\s*<td>\$\{labelCount\} etiquetas<\/td>\s*\n\s*<td>\$\{d\.created_by_username \|\| '-'\}<\/td>\s*\n\s*<td style="color: \$\{borderColor\}; font-weight: bold;">\$\{dashboard\.formatCurrency\(d\.total_value\)\}<\/td>\s*\n\s*<td>\$\{statusLabel\}<\/td>/g,
    `<td>\${utils.formatDateTime(d.created_at).replace(' ', '<br>')}</td>\n                    <td>\n                        <strong>\${d.event_name}</strong><br>\n                        <small class="text-muted" style="color: var(--primary);">\${d.client_name || 'Não vinculado'}</small>\n                        \${missingWarning}\n                    </td>\n                    <td>\${labelCount}</td>\n                    <td>\${d.created_by_username || '-'}</td>\n                    <td style="color: \${borderColor}; font-weight: bold;">\${dashboard.formatCurrency(d.total_value)}</td>\n                    <td>\${statusLabel}</td>`
);

// Fallback in case of subtle differences
d = d.replace(/<td>\$\{utils\.formatDateTime\(d\.created_at\)\}<\/td>/g, "<td>${utils.formatDateTime(d.created_at).replace(' ', '<br>')}</td>");

// Replace the labelCount HTML without breaking
d = d.replace(/<td>\$\{labelCount\} etiquetas<\/td>/g, "<td>${labelCount}</td>");

// Wait, the status is already injected via <td>${statusLabel}</td> previously, but I added it just now? No, wait!
// The HTML for Desmontagem had missingWarning inside the "Evento" column. And "Status" column is at the end? Let's check `index.html` for Desmontagem!
// Data, Evento, Qtd. Etiquetas, Responsavel, Total, Status, Acoes.
// So:
// 1. Data
// 2. Evento
// 3. Qtd. Etiquetas
// 4. Responsavel
// 5. Total
// 6. Status
// 7. Acoes

fs.writeFileSync('js/components/desmontagem.js', d);

console.log('Fixed Desmontagem');
