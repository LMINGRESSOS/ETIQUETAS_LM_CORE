const fs = require('fs');

try {
    const calHtml = fs.readFileSync('cal_block.html', 'utf8');
    let newHtml = fs.readFileSync('public/index.html', 'utf8');

    const calStart = newHtml.indexOf('<div id="calendarioView"');
    const managerStart = newHtml.indexOf('<div id="managerModal"');
    
    if (calStart !== -1 && managerStart !== -1) {
        // Go backwards from managerModal to find its preceding comment
        let replaceEnd = newHtml.lastIndexOf('<!--', managerStart);
        if (replaceEnd === -1 || replaceEnd < calStart) replaceEnd = managerStart;
        
        const finalHtml = newHtml.substring(0, calStart) + calHtml + '\n      ' + newHtml.substring(replaceEnd);
        fs.writeFileSync('public/index.html', finalHtml, 'utf8');
        console.log('Successfully injected cal_block!');
    } else {
        console.log('Could not find calStart or managerStart');
    }
} catch (err) {
    console.error(err);
}
