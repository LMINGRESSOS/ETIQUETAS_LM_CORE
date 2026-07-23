const fs = require('fs');
const js = fs.readFileSync('firebase/public/js/components/desmontagem.js', 'utf8');
const ids = [...new Set([...js.matchAll(/getElementById\('([^']+)'\)/g)].map(m => m[1]))];
const html = fs.readFileSync('firebase/public/index.html', 'utf8');
const missing = ids.filter(id => !html.includes('id="'+id+'"') && !html.includes("id='"+id+"'"));
console.log('Missing IDs for desmontagem:', missing);
