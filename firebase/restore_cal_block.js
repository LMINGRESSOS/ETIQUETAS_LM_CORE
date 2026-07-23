const fs = require('fs');

try {
    const calHtml = fs.readFileSync('cal_block.html', 'utf8');
    let newHtml = fs.readFileSync('public/index.html', 'utf8');

    // Now find where to replace in public/index.html
    const newStart = newHtml.indexOf('<div id="calendarioView"');
    if (newStart !== -1) {
        let newEnd = newHtml.indexOf('<!-- Aba Etiqueta -->', newStart);
        if (newEnd === -1) {
           newEnd = newHtml.indexOf('<div id="etiquetaView"', newStart);
        }
        
        if (newEnd !== -1) {
            const finalHtml = newHtml.substring(0, newStart) + calHtml + '\n      ' + newHtml.substring(newEnd);
            fs.writeFileSync('public/index.html', finalHtml, 'utf8');
            console.log('calendarioView completely restored from cal_block.html!');
        } else {
            console.log('Could not find the end of calendarioView in index.html');
        }
    } else {
        console.log('Could not find calendarioView in index.html to replace');
    }

} catch (err) {
    console.error(err);
}
