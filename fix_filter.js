const fs = require('fs');
let html = fs.readFileSync('firebase/public/index.html', 'utf8');

// The montagem filters section has a desmontagemFilterDateType select which doesn't belong there
const wrongFilter = '<div class="input-group" style="flex: unset; width: auto;"><label>Filtrar por</label><select id="desmontagemFilterDateType" onchange="desmontagem.applyPresetFilter()"><option value="montagem" selected>Data de Montagem</option><option value="desmontagem">Data de Desmontagem</option></select></div>';

const montagemContainerIdx = html.indexOf('id="montagemHistoryContainer"');
console.log('montagemHistoryContainer at:', montagemContainerIdx);

// Find all occurrences
let pos = 0;
const occurrences = [];
while (true) {
    const idx = html.indexOf(wrongFilter, pos);
    if (idx === -1) break;
    occurrences.push(idx);
    pos = idx + 1;
}
console.log('Found', occurrences.length, 'occurrences at positions:', occurrences);

// Remove the one in the montagem section (after montagemHistoryContainer)
for (let i = occurrences.length - 1; i >= 0; i--) {
    const occ = occurrences[i];
    if (occ > montagemContainerIdx && occ < montagemContainerIdx + 2000) {
        console.log('Removing occurrence at', occ, '(in montagem section)');
        html = html.substring(0, occ) + html.substring(occ + wrongFilter.length);
    }
}

fs.writeFileSync('firebase/public/index.html', html, 'utf8');
console.log('Done');
