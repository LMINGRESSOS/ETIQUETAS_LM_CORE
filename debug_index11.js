const fs = require('fs');
const html = fs.readFileSync('firebase/public/index.html', 'utf8');
const navs = html.match(/data-view="([^"]+)"/g);
console.log('Navs:', navs);

const ids = html.match(/id="([^"]+)"/g).filter(id => id.includes('esmontagem'));
console.log('Desmontagem related IDs:', ids);
