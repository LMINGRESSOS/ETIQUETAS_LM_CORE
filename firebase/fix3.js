const fs = require('fs');
let c = fs.readFileSync('public/js/app.js', 'utf8');

c = c.replace(/\} else if \(viewName === 'etiqueta'\) \{/, 
`} else if (viewName === 'dashboard') {
            dashboard.loadLabels();
        } else if (viewName === 'etiqueta') {`);

fs.writeFileSync('public/js/app.js', c);
console.log("Fixed dashboard switchTab!");
