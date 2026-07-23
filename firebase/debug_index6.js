const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');
const divs = html.match(/<div id="([^"]+View)"/g);
console.log('Views:', divs);

const modais = html.match(/<div id="([^"]+Modal)"/g);
console.log('Modais:', modais);
