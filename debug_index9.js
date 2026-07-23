const fs = require('fs');
let html = fs.readFileSync('index_head.html', 'utf8');
html = html.replace(/\0/g, ''); // strip NUL bytes if UTF-16 read as UTF-8
const divs = html.match(/id="([^"]+View)"/g);
console.log('Views in HEAD:', divs);
