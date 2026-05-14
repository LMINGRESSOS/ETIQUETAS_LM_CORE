const fs = require('fs');
let c = fs.readFileSync('public/styles/main.css', 'utf8');

c = c.replace(/\.app-layout \{\r?\n\s*display: flex;\r?\n\s*height: 100vh;/g, 
`.app-layout {
  display: flex;
  /* position: fixed works better with body zoom: 90% than height: 100vh */
  position: fixed;
  top: 0; bottom: 0; left: 0; right: 0;`);

fs.writeFileSync('public/styles/main.css', c);
console.log("Fixed main.css app-layout height!");
