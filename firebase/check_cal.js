const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');
console.log('calendarioView:', html.includes('calendarioView'));
console.log('nav-item calendario:', html.includes('data-view="calendario"'));
