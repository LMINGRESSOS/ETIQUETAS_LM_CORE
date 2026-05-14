const fs = require('fs');
let c = fs.readFileSync('public/js/components/desmontagem.js', 'utf8');
const target = `            endDateEl.value = \`\${year}-\${month}-\${new Date(year, today.getMonth() + 1, 0).getDate()}\`;
            const dayOfWeek = today.getDay(); // 0-6`;
const replacement = `            endDateEl.value = \`\${year}-\${month}-\${new Date(year, today.getMonth() + 1, 0).getDate()}\`;
        } else if (preset === 'semana') {
            const dayOfWeek = today.getDay(); // 0-6`;
c = c.replace(target, replacement);
fs.writeFileSync('public/js/components/desmontagem.js', c);
console.log('Fixed syntax in desmontagem');
