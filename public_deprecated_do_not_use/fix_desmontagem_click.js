const fs = require('fs');

let p = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/desmontagem.js';
let c = fs.readFileSync(p, 'utf8');

// Update pending rows
c = c.replace(
    /<tr style="background-color: rgba\(241, 196, 15, 0\.15\); border-left: 4px solid var\(--warning-color\); opacity: 0\.9;">/g,
    '<tr style="cursor: pointer; background-color: rgba(241, 196, 15, 0.15); border-left: 4px solid var(--warning-color); opacity: 0.9;" onclick="desmontagem.startSpecific(\'${d.event_name.replace(/\'/g, "\\\\\'")}\')">'
);

// Update concluded rows - replace onclick and add expand button
c = c.replace(
    /onclick="desmontagem\.toggleDisassemblyExpand\(event, \${d\.id}\)"/g,
    'onclick="desmontagem.editDisassembly(\'${d.id}\')"'
);

// Add expand button to concluded rows actions
c = c.replace(
    /<td style="text-align: center; white-space: nowrap;">\s*<button class="btn btn-secondary" style="padding: 0\.3rem; margin-right: 0\.25rem;" onclick="event\.stopPropagation\(\); desmontagem\.editDisassembly\('\${d\.id}'\)" title="Editar Desmontagem">/g,
    `<td style="text-align: center; white-space: nowrap;">
                        <button class="btn btn-secondary" style="padding: 0.3rem; margin-right: 0.25rem;" onclick="event.stopPropagation(); desmontagem.toggleDisassemblyExpand(event, \${d.id})" title="Ver Detalhes"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><polyline points="6 9 12 15 18 9"></polyline></svg></button>
                        <button class="btn btn-secondary" style="padding: 0.3rem; margin-right: 0.25rem;" onclick="event.stopPropagation(); desmontagem.editDisassembly('\${d.id}')" title="Editar Desmontagem">`
);

fs.writeFileSync(p, c);
console.log('desmontagem.js updated.');

// Bump cache to v=201
p = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/index.html';
c = fs.readFileSync(p, 'utf8');
c = c.replace(/\?v=200/g, '?v=201');
fs.writeFileSync(p, c);
console.log('index.html cache bumped to v=201');
