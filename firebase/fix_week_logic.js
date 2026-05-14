const fs = require('fs');

function updateJsFile(filename, isDesmontagem) {
    let content = fs.readFileSync(filename, 'utf8');
    
    // We will use regex to find the 'semana' block in applyPresetFilter
    // Since we manually edited them, they might look slightly different, but the core logic is there.
    
    const replacement = isDesmontagem 
        ? `// Semana anterior (Quarta a Terça)
            const dayOfWeek = today.getDay(); // 0-6
            const diffToWednesday = (dayOfWeek + 7 - 3) % 7;
            const firstDayOfWeek = new Date(today);
            firstDayOfWeek.setDate(today.getDate() - diffToWednesday - 7);
            const lastDayOfWeek = new Date(firstDayOfWeek);
            lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 6);`
        : `// Semana atual (Quarta a Terça)
            const dayOfWeek = today.getDay(); // 0-6
            const diffToWednesday = (dayOfWeek + 7 - 3) % 7;
            const firstDayOfWeek = new Date(today);
            firstDayOfWeek.setDate(today.getDate() - diffToWednesday);
            const lastDayOfWeek = new Date(firstDayOfWeek);
            lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 6);`;

    // Try to replace the exact block we put earlier
    // In montagem/fluxo we put:
    // const dayOfWeek = today.getDay(); // 0-6
    // const diffToWednesday = (dayOfWeek + 7 - 3) % 7;
    // const firstDayOfWeek = new Date(today);
    // firstDayOfWeek.setDate(today.getDate() - diffToWednesday);
    // const lastDayOfWeek = new Date(firstDayOfWeek);
    // lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 7);

    // In desmontagem we put:
    // const dayOfWeek = today.getDay(); // 0-6
    // const diffToWednesday = (dayOfWeek + 7 - 3) % 7;
    // const firstDayOfWeek = new Date(today);
    // firstDayOfWeek.setDate(today.getDate() - diffToWednesday - 7); // Semana anterior
    // const lastDayOfWeek = new Date(firstDayOfWeek);
    // lastDayOfWeek.setDate(firstDayOfWeek.getDate() + 7);

    const regex = /const dayOfWeek = today\.getDay\(\);\s*\/\/\s*0-6\s*const diffToWednesday = \(dayOfWeek \+ 7 - 3\) % 7;\s*const firstDayOfWeek = new Date\(today\);\s*firstDayOfWeek\.setDate\(today\.getDate\(\) - diffToWednesday(?: - 7)?\);(?: \/\/ Semana anterior)?\s*const lastDayOfWeek = new Date\(firstDayOfWeek\);\s*lastDayOfWeek\.setDate\(firstDayOfWeek\.getDate\(\) \+ 7\);/g;

    if (regex.test(content)) {
        content = content.replace(regex, replacement);
        fs.writeFileSync(filename, content);
        console.log('Updated: ' + filename);
    } else {
        console.log('Regex failed for: ' + filename);
    }
}

function updateIndexHtml() {
    let content = fs.readFileSync('public/index.html', 'utf8');
    content = content.replace(/Esta Semana \(Qua-Qua\)/g, "Esta Semana (Qua-Ter)");
    fs.writeFileSync('public/index.html', content);
    console.log('Updated index.html');
}

updateJsFile('public/js/components/montagem.js', false);
updateJsFile('public/js/components/desmontagem.js', true);
updateJsFile('public/js/components/fluxo.js', false);
updateIndexHtml();
