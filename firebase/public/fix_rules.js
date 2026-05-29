const fs = require('fs');
let p = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/dashboard.js';
let c = fs.readFileSync(p, 'utf8');

c = c.replace(
    "${(!isDeleted && (isMaster || label.created_by === app.user.id)) ? `",
    "${(!isDeleted && (isMaster || label.created_by === app.user.id || label.status === 'consumida')) ? `"
);
fs.writeFileSync(p, c);

p = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/etiqueta.js';
c = fs.readFileSync(p, 'utf8');
c = c.replace(
    "${(isMaster || base.created_by === app.user.id) ? `",
    "${(isMaster || base.created_by === app.user.id || (base.status === 'consumida' || (base.items && base.items.some(x => x.status === 'consumida')))) ? `"
);
c = c.replace(
    "${(!isDeleted && (isMaster || label.created_by === app.user.id)) ? `",
    "${(!isDeleted && (isMaster || label.created_by === app.user.id || label.status === 'consumida')) ? `"
);
fs.writeFileSync(p, c);

p = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/functions/routes/labels.routes.js';
c = fs.readFileSync(p, 'utf8');

c = c.replace(
    "sql += ' AND (l.id = ? OR l.code LIKE ?)';\n                params.push(search, `%${search}%`);",
    "sql += ' AND (l.id = ? OR l.code LIKE ? OR l.barcode_data LIKE ?)';\n                params.push(search, `%${search}%`, `%${search}%`);"
);
c = c.replace(
    "sql += ' AND (l.code LIKE ? OR l.event_name LIKE ?)';\n                params.push(`%${search}%`, `%${search}%`);",
    "sql += ' AND (l.code LIKE ? OR l.barcode_data LIKE ? OR l.event_name LIKE ?)';\n                params.push(`%${search}%`, `%${search}%`, `%${search}%`);"
);

fs.writeFileSync(p, c);

p = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/montagem.js';
c = fs.readFileSync(p, 'utf8');
c = c.replace(
    "(l.code && String(l.code).toLowerCase() === searchCode) || \n                        String(l.id) === searchCode",
    "(l.code && String(l.code).toLowerCase() === searchCode) || \n                        (l.barcode_data && String(l.barcode_data).toLowerCase() === searchCode) || \n                        String(l.id) === searchCode"
);
fs.writeFileSync(p, c);

p = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/desmontagem.js';
c = fs.readFileSync(p, 'utf8');
c = c.replace(
    "(l.code && String(l.code).toLowerCase() === searchCode) || \n                        String(l.id) === searchCode",
    "(l.code && String(l.code).toLowerCase() === searchCode) || \n                        (l.barcode_data && String(l.barcode_data).toLowerCase() === searchCode) || \n                        String(l.id) === searchCode"
);
fs.writeFileSync(p, c);

console.log('Fixed scripts');
