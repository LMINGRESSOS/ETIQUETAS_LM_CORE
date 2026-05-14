const fs = require('fs');
let c = fs.readFileSync('routes/disassemblies.routes.js', 'utf8');

c = c.replace(
    /res\.json\(\{ closedCount \}\);/g,
    'res.json({ closedCount, closedEvents: partials.map(p => p.event_name) });'
);

fs.writeFileSync('routes/disassemblies.routes.js', c);
console.log('Fixed backend response for auto-close');
