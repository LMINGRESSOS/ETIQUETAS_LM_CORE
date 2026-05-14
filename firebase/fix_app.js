const fs = require('fs'); 
let appJs = fs.readFileSync('public/js/app.js', 'utf8'); 
const targetRegex = /let html = '';\s*alertas\.forEach\(a => \{\s*html \+= `[^`]+`;\s*\}\);/; 
const replacement = `let html = '';
        const colorMap = {
            'Tipo 2': '#3498db',
            'Tipo 5': '#9b59b6',
            'Tipo 10': '#722f37',
            'Bloco': '#e67e22',
            'Moedas': '#f1c40f'
        };
        alertas.forEach(a => {
            const color = colorMap[a.label] || 'var(--warning-color)';
            html += \`
                <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.5rem 0.6rem; background: var(--bg-secondary); border-radius: 8px; margin-bottom: 0.4rem; border-left: 3px solid \${color}; font-size: 0.95rem;">
                    <strong style="color: \${color};">\${a.label}</strong>
                    <span>Sistema: <strong>\${a.sistema}</strong> / Previsto: <strong>\${a.previsto}</strong></span>
                    <span style="color: var(--error-color); font-weight: 700;">Faltam \${a.faltam}</span>
                </div>
            \`;
        });`; 
appJs = appJs.replace(targetRegex, replacement); 
fs.writeFileSync('public/js/app.js', appJs); 
console.log('Replaced successfully');
