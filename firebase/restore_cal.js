const fs = require('fs');

try {
    const oldHtml = fs.readFileSync('test1.html', 'utf16le');
    let newHtml = fs.readFileSync('public/index.html', 'utf8');

    // Find the original calendarioView
    const startIdx = oldHtml.indexOf('<div id="calendarioView"');
    if (startIdx === -1) {
        console.log('calendarioView not found in test1.html');
        process.exit(1);
    }

    // Find the next view to know where calendarioView ends
    const nextViewIdx = oldHtml.indexOf('<!-- Aba Etiqueta -->', startIdx);
    let calHtml = oldHtml.substring(startIdx, nextViewIdx !== -1 ? nextViewIdx : undefined);

    calHtml = calHtml.replace(/\uFFFD/g, ''); // Remove replacement chars just in case

    // Make sure it has hidden class
    calHtml = calHtml.replace('<div id="calendarioView" class="view-content"', '<div id="calendarioView" class="view-content hidden"');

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
            console.log('calendarioView completely restored!');
        } else {
            console.log('Could not find the end of calendarioView in index.html');
        }
    } else {
        console.log('Could not find calendarioView in index.html to replace');
    }

} catch (err) {
    console.error(err);
}
