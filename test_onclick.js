const jsdom = require('jsdom');
const { JSDOM } = jsdom;

const dom = new JSDOM(`
  <!DOCTYPE html>
  <html>
    <body>
      <button id="mybtn" onclick="try { calendario.test(); console.log('success'); } catch(e) { console.error('Error in onclick:', e.message); }">Click Me</button>
      <script>
        const calendario = {
            test: function() { console.log('test called'); }
        };
      </script>
    </body>
  </html>
`, { runScripts: "dangerously" });

const btn = dom.window.document.getElementById('mybtn');
btn.click();
