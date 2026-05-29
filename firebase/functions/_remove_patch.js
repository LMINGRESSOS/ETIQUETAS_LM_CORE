const fs = require('fs');
const path = 'routes/assemblies.routes.js';
let c = fs.readFileSync(path, 'utf8');

c = c.replace(/router\.get\('\/fixclients', async \(req, res\) => \{[\s\S]*?\}\);\n/, '');

fs.writeFileSync(path, c);
console.log('Removed /fixclients route');
