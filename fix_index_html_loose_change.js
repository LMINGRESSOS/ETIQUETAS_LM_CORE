const fs = require('fs');
let content = fs.readFileSync('firebase/public/index.html', 'utf8');

// 1. Remove the global montagemTrocoAvulso input
const headerRegex = /<div style="display: flex; align-items: center; gap: 0\.5rem; background: var\(--bg-card\); padding: 0\.2rem 0\.5rem; border-radius: 6px; border: 1px solid var\(--border-color\);">\s*<label for="montagemTrocoAvulso"[\s\S]*?<\/div>/;
content = content.replace(headerRegex, '');

// 2. Add the loose change container below the table
const tableContainerEndRegex = /<\/table>\s*<\/div>/;
content = content.replace(
    tableContainerEndRegex, 
    `</table>
                </div>
                <div id="montagemLooseChangeContainer" style="margin-top: 1rem; display: flex; flex-direction: column; gap: 0.5rem; background: var(--bg-surface); border-radius: 8px; border: 1px solid var(--border-color); padding: 1rem;">
                    <h4 style="margin: 0 0 0.5rem 0; font-size: 0.95rem; color: var(--text-color);">Troco Avulso por Caixa</h4>
                    <div id="montagemLooseChangeInputs" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 0.5rem;"></div>
                </div>`
);

fs.writeFileSync('firebase/public/index.html', content);
console.log("Patched index.html successfully.");
