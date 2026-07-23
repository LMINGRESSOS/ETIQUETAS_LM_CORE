const fs = require('fs');
let indexHtml = fs.readFileSync('index.html', 'utf8');

indexHtml = indexHtml.replace(/v=123/g, 'v=124');

fs.writeFileSync('index.html', indexHtml);
console.log('Bumped version to 124.');
