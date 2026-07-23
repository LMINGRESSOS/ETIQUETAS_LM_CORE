const fs = require('fs');
const content = fs.readFileSync('public/index.html', 'utf8');
const matches = content.match(/<div[^>]*id="dash[^"]*"[^>]*>/g);
console.log(matches);
