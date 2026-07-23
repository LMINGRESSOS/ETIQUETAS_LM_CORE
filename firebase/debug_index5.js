const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');
const calStart = 76834;
const mainEnd = 86247;
const snippet = html.substring(calStart, mainEnd);
const divs = snippet.match(/<div id="([^"]+)"/g);
console.log(divs);
