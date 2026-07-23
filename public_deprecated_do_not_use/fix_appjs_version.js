const fs = require('fs');

let indexHtml = fs.readFileSync('index.html', 'utf8');

indexHtml = indexHtml.replace(
    /<script src="\/js\/app\.js\?v=\d+"><\/script>/g,
    '<script src="/js/app.js?v=122"></script>'
);

fs.writeFileSync('index.html', indexHtml);
console.log('Fixed app.js version.');
