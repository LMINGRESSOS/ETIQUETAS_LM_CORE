const fs = require('fs');
const path = 'firebase/public/js/components/desmontagem.js';
let content = fs.readFileSync(path, 'utf8');

// The corrupted arrow is usually ? or  or ↳
content = content.replace(/color: var\(--text-muted\);"\>.*?\<\/span\>\<strong\>\#\$\{item.actualId\}\<\/strong\>/g, 'color: var(--text-muted);">&#8627;</span><strong>#${item.actualId}</strong>');

fs.writeFileSync(path, content, 'utf8');
console.log('Fixed arrow in ' + path);
