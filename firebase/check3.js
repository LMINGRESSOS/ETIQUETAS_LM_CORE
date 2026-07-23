const fs = require('fs');
const content = fs.readFileSync('public/index.html', 'utf8');
console.log('Contains nav item:', content.includes('data-view="calendario"'));
console.log('Contains tabCalendario:', content.includes('tabCalendario'));
