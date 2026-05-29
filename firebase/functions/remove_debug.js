const fs = require('fs');
const path = 'routes/labels.routes.js';
let c = fs.readFileSync(path, 'utf8');

const regex = /router\.get\('\/debug924', async \(req, res\) => \{[\s\S]*?\}\);\n/;
c = c.replace(regex, '');

fs.writeFileSync(path, c);
console.log('Removed debug route');
