const fs = require('fs');
let appJs = fs.readFileSync('public/js/app.js', 'utf8');

const targetStr = `} else if (viewName === 'calculoTroco') {`;
const insertStr = `} else if (viewName === 'calendario') {
            if (typeof calendario !== 'undefined') calendario.init();
        } else if (viewName === 'calculoTroco') {`;

if (appJs.includes(targetStr) && !appJs.includes('viewName === \'calendario\'')) {
    appJs = appJs.replace(targetStr, insertStr);
}

fs.writeFileSync('public/js/app.js', appJs, 'utf8');
