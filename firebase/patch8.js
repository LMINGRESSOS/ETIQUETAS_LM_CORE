const fs = require('fs');
let c = fs.readFileSync('functions/routes/blocagem.routes.js', 'utf8');

c = c.replace(/AND created_at >= '2026-04-27'/, "AND created_at >= ?");
c = c.replace(/db\.all\([\s\S]*?\);/m, (match) => {
    return match.replace(/\);$/, ", ['2026-04-27']);");
});

fs.writeFileSync('functions/routes/blocagem.routes.js', c);
console.log('Fixed parameterized SQL query!');
