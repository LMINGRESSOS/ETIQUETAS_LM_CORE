const fs = require('fs');

// 1. Fix index.html inline TH styles
let indexHtml = fs.readFileSync('index.html', 'utf8');

// Montagem
indexHtml = indexHtml.replace(/<th>Data<\/th>/g, '<th style="text-align: center;">Data</th>');
indexHtml = indexHtml.replace(/<th>Evento<\/th>/g, '<th style="text-align: center;">Evento</th>');
indexHtml = indexHtml.replace(/<th>Responsável<\/th>/g, '<th style="text-align: center;">Responsável</th>');
indexHtml = indexHtml.replace(/<th>Qtd\. Etiquetas<\/th>/g, '<th style="text-align: center;">Qtd. Etiquetas</th>');
indexHtml = indexHtml.replace(/<th>Caixas<\/th>/g, '<th style="text-align: center;">Caixas</th>');
indexHtml = indexHtml.replace(/<th>Fotos<\/th>/g, '<th style="text-align: center;">Fotos</th>');
indexHtml = indexHtml.replace(/<th>Total<\/th>/g, '<th style="text-align: center;">Total</th>');
indexHtml = indexHtml.replace(/<th>Status<\/th>/g, '<th style="text-align: center;">Status</th>');

// Update versions
indexHtml = indexHtml.replace(/v=122/g, 'v=123');

fs.writeFileSync('index.html', indexHtml);


// 2. Fix montagem.js
let monJs = fs.readFileSync('js/components/montagem.js', 'utf8');
// replace standard <td> with <td style="text-align: center;">
monJs = monJs.replace(/<td>\$\{utils\.formatDateTime/g, '<td style="text-align: center;">${utils.formatDateTime');
monJs = monJs.replace(/<td>\n\s*<div style="display: flex;/g, '<td style="text-align: center;">\n                        <div style="display: flex;');
monJs = monJs.replace(/<td><strong>\$\{a\.event_name/g, '<td style="text-align: center;"><strong>${a.event_name');
monJs = monJs.replace(/<td>\$\{a\.created_by_username/g, '<td style="text-align: center;">${a.created_by_username');
monJs = monJs.replace(/<td>\$\{labelCount\}/g, '<td style="text-align: center;">${labelCount}');
monJs = monJs.replace(/<td>📦/g, '<td style="text-align: center;">📦');
monJs = monJs.replace(/<td>📷/g, '<td style="text-align: center;">📷');
monJs = monJs.replace(/<td>\$\{statusHtml\}/g, '<td style="text-align: center;">${statusHtml}');

// replace colorized tds adding text-align
monJs = monJs.replace(/<td style="color: var\(--success-color\);/g, '<td style="text-align: center; color: var(--success-color);');

fs.writeFileSync('js/components/montagem.js', monJs);

// 3. Fix desmontagem.js
let desJs = fs.readFileSync('js/components/desmontagem.js', 'utf8');
desJs = desJs.replace(/<td>\$\{utils\.formatDateTime/g, '<td style="text-align: center;">${utils.formatDateTime');
desJs = desJs.replace(/<td>\n\s*<strong>\$\{d\.event_name/g, '<td style="text-align: center;">\n                        <strong>${d.event_name');
desJs = desJs.replace(/<td><strong>\$\{d\.event_name/g, '<td style="text-align: center;"><strong>${d.event_name');
desJs = desJs.replace(/<td>\$\{d\.created_by_username/g, '<td style="text-align: center;">${d.created_by_username');
desJs = desJs.replace(/<td>\$\{labelCount\}/g, '<td style="text-align: center;">${labelCount}');
desJs = desJs.replace(/<td>\$\{statusLabel\}/g, '<td style="text-align: center;">${statusLabel}');
desJs = desJs.replace(/<td>\$\{statusBadge\}/g, '<td style="text-align: center;">${statusBadge}');
desJs = desJs.replace(/<td style="color: var\(--text-muted\);">\$\{labelCount\}/g, '<td style="text-align: center; color: var(--text-muted);">${labelCount}');
desJs = desJs.replace(/<td style="color: var\(--primary\);/g, '<td style="text-align: center; color: var(--primary);');
desJs = desJs.replace(/<td style="color: \$\{borderColor\};/g, '<td style="text-align: center; color: ${borderColor};');
desJs = desJs.replace(/<td>\n\s*<div style="display: flex; align-items: center; justify-content: center; gap: 0.5rem;"/g, '<td style="text-align: center;">\n                        <div style="display: flex; align-items: center; justify-content: center; gap: 0.5rem;"');

fs.writeFileSync('js/components/desmontagem.js', desJs);

console.log('Done inline centering');
