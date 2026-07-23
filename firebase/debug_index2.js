const fs = require('fs');
let newHtml = fs.readFileSync('public/index.html', 'utf8');
const calStart = 76834;
const nextView = newHtml.indexOf('<div id="', calStart + 20);
console.log('nextView:', nextView);
if (nextView !== -1) {
    console.log(newHtml.substring(nextView, nextView + 100));
}
