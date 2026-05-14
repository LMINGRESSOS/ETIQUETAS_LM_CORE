const fs = require('fs');
let content = fs.readFileSync('firebase/public/js/components/montagem.js', 'utf8');

content = content.replace(
    /<td>\$\{statusHtml\}<\/td>/g,
    "<td>${a.created_by_username || '-'}</td>\n                    <td>${statusHtml}</td>"
);

content = content.replace(/colspan="7"/g, 'colspan="8"');

fs.writeFileSync('firebase/public/js/components/montagem.js', content);
console.log("Patched montagem.js successfully.");
