const fs = require('fs');
const file = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/functions/routes/labels.routes.js';
let content = fs.readFileSync(file, 'utf8');

const target = `        if (req.query.search) {
            const search = req.query.search;
            const isNumeric = /^\\d+$/.test(search);

            if (isNumeric) {
                sql += ' AND (l.id = ? OR l.code LIKE ?)';
                params.push(search, \`%\${search}%\`);
            } else {
                sql += ' AND (l.code LIKE ? OR l.event_name LIKE ?)';
                params.push(\`%\${search}%\`, \`%\${search}%\`);
            }
        }`;

const replacement = `        if (req.query.search) {
            const search = req.query.search;
            const isNumeric = /^\\d+$/.test(search);
            const isBarcodeFormat = /^(\\d+)U/.test(search);

            if (isNumeric) {
                sql += ' AND (l.id = ? OR l.code LIKE ?)';
                params.push(search, \`%\${search}%\`);
            } else if (isBarcodeFormat) {
                const extractedId = search.match(/^(\\d+)U/)[1];
                sql += ' AND (l.id = ? OR l.code LIKE ? OR l.event_name LIKE ?)';
                params.push(extractedId, \`%\${search}%\`, \`%\${search}%\`);
            } else {
                sql += ' AND (l.code LIKE ? OR l.event_name LIKE ?)';
                params.push(\`%\${search}%\`, \`%\${search}%\`);
            }
        }`;

content = content.replace(target, replacement);
fs.writeFileSync(file, content);
console.log('Patched');
