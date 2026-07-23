const fs = require('fs');
let html = fs.readFileSync('firebase/test1.html', 'utf16le');
html = html.replace(/\0/g, ''); // strip NUL bytes
const divs = html.match(/id="([^"]+View)"/g);
console.log('Views in test1.html:', divs);
