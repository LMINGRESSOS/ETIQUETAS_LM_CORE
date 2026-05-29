const fs = require('fs');
const path = 'firebase/public/js/components/calculoTroco.js';
let content = fs.readFileSync(path, 'utf8');

// Fix non-existent CSS variables that caused transparency
content = content.replace(/var\(--bg-surface\)/g, 'var(--bg-tertiary)');
content = content.replace(/var\(--bg-color\)/g, 'var(--bg-hover)');

fs.writeFileSync(path, content, 'utf8');
console.log('Fixed CSS variables for transparent autocomplete');
