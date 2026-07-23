const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');

const calStart = html.indexOf('<div id="calendarioView"');
const mainEnd = html.indexOf('</main>', calStart);
console.log('calStart:', calStart, 'mainEnd:', mainEnd);
if (mainEnd !== -1) {
    console.log(html.substring(mainEnd - 200, mainEnd + 50));
}
