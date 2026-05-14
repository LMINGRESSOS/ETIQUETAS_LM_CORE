const fs = require('fs');
let c = fs.readFileSync('routes/labels.routes.js', 'utf8');

c = c.replace(
    /SELECT id FROM labels WHERE status = 'consumida' AND note_type = \? LIMIT \?/,
    "SELECT id FROM labels WHERE status = 'consumida' AND note_type = ? LIMIT ${qty}"
);

c = c.replace(
    /\[note_type,\s*qty\]/,
    "[note_type]"
);

fs.writeFileSync('routes/labels.routes.js', c);
console.log('Fixed limit');
