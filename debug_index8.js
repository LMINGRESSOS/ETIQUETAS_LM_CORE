const fs = require('fs');
const html = fs.readFileSync('index_head.html', 'utf8');
const divs = html.match(/id="([a-zA-Z0-9]+View)"/g);
console.log('Views in HEAD:', divs);
