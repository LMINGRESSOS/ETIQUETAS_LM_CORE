const fs = require('fs');
const content = fs.readFileSync('public/index.html', 'utf8');
const idx = content.indexOf('<div id="dashboardView"');
console.log(content.substring(idx - 200, idx + 200));