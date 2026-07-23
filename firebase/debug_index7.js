const fs = require('fs');
const html = fs.readFileSync('index_head.html', 'utf8');
const divs = html.match(/<div id="([^"]+View)"/g);
console.log('Views in HEAD:', divs);
