const fs = require('fs');
let c = fs.readFileSync('public/js/app.js', 'utf8');
c = c.replace(/} else if \(viewName === 'fluxo'\) \{\s*fluxo.load\(\);\s*\}/, 
`} else if (viewName === 'fluxo') {
            fluxo.load();
        } else if (viewName === 'calculoTroco') {
            if (!window.calculoTrocoInitialized) {
                calculoTrocoModule.init();
                window.calculoTrocoInitialized = true;
            }
        }`);
fs.writeFileSync('public/js/app.js', c);
