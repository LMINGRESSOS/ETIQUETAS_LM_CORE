const fs = require('fs');

function updateJsFile(filename) {
    let content = fs.readFileSync(filename, 'utf8');
    
    // Replace the week calculation block
    const targetRegex = /\/\/\s*Semana de quinta a quarta[\s\S]*?const lastDayOfWeek = new Date\(firstDayOfWeek\);\s*lastDayOfWeek\.setDate\(firstDayOfWeek\.getDate\(\) \+ 6\);/m;
    
    const replacement = `// Semana de quarta a quarta
            const dayOfWeek = today.getDay(); // 0-6
            const diffToWednesday = (dayOfWeek + 7 - 3) % 7;
            const firstDayOfWeek = new Date(today);
            firstDayOfWeek.setDate(today.getDate() - diffToWednesday);
            const lastDayOfWeek = new Date(firstDayOfWeek);
            lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 7);`;

    if (targetRegex.test(content)) {
        content = content.replace(targetRegex, replacement);
        fs.writeFileSync(filename, content);
        console.log('Updated JS: ' + filename);
    } else {
        console.log('Could not find target in: ' + filename);
    }
}

function updateIndexHtml() {
    let content = fs.readFileSync('public/index.html', 'utf8');
    
    // 1. Update montagemFilterPreset
    content = content.replace(
        /<select id="montagemFilterPreset" onchange="montagem\.applyPresetFilter\(\)">\s*<option value="todos">Todos<\/option>\s*<option value="mes" selected>Este Mês<\/option>\s*<option value="semana">Esta Semana \(Qui-Qua\)<\/option>/g,
        `<select id="montagemFilterPreset" onchange="montagem.applyPresetFilter()">
                  <option value="todos">Todos</option>
                  <option value="mes">Este Mês</option>
                  <option value="semana" selected>Esta Semana (Qua-Qua)</option>`
    );

    // 2. Update desmontagemFilterPreset
    content = content.replace(
        /<select id="desmontagemFilterPreset" onchange="desmontagem\.applyPresetFilter\(\)">\s*<option value="todos">Todos<\/option>\s*<option value="mes" selected>Este Mês<\/option>\s*<option value="semana">Esta Semana \(Qui-Qua\)<\/option>/g,
        `<select id="desmontagemFilterPreset" onchange="desmontagem.applyPresetFilter()">
                  <option value="todos">Todos</option>
                  <option value="mes">Este Mês</option>
                  <option value="semana" selected>Esta Semana (Qua-Qua)</option>`
    );

    // 3. Update fluxoFilterPreset (assuming it might have different structure, let's use regex that finds the options)
    content = content.replace(
        /<select id="fluxoFilterPreset" onchange="fluxo\.applyPresetFilter\(\)">[\s\S]*?<\/select>/,
        `<select id="fluxoFilterPreset" onchange="fluxo.applyPresetFilter()">
                  <option value="todos">Todos</option>
                  <option value="mes">Este Mês</option>
                  <option value="semana" selected>Esta Semana (Qua-Qua)</option>
                </select>`
    );
    
    // Also catch any lingering "Qui-Qua" text globally just in case
    content = content.replace(/Esta Semana \(Qui-Qua\)/g, "Esta Semana (Qua-Qua)");

    fs.writeFileSync('public/index.html', content);
    console.log('Updated index.html');
}

updateJsFile('public/js/components/montagem.js');
updateJsFile('public/js/components/desmontagem.js');
updateJsFile('public/js/components/fluxo.js');
updateIndexHtml();
