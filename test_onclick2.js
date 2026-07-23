const fs = require('fs');
fs.writeFileSync('C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/test_calendario.js', 'const calendario = { test: function() { console.log("test called from file"); } };', 'utf8');

const jsdom = require('jsdom');
const { JSDOM } = jsdom;

const dom = new JSDOM(`
  <!DOCTYPE html>
  <html>
    <body>
      <button id="mybtn" onclick="try { calendario.test(); console.log('success'); } catch(e) { console.error('Error in onclick:', e.message); }">Click Me</button>
      <script src="file:///C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/test_calendario.js"></script>
    </body>
  </html>
`, { runScripts: "dangerously", resources: "usable" });

dom.window.document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        const btn = dom.window.document.getElementById('mybtn');
        btn.click();
    }, 1000);
});
