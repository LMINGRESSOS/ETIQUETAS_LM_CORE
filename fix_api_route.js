const fs = require('fs');
const path = 'firebase/public/js/components/calculoTroco.js';
let content = fs.readFileSync(path, 'utf8');

const target = 'const res = await app.apiRequest(`/api/clients/${partnerId}/assemblies`);';
const replacement = 'const res = await app.apiRequest(`/api/assemblies?client_id=${partnerId}`);';

if (content.includes(target)) {
    content = content.replace(target, replacement);
    fs.writeFileSync(path, content, 'utf8');
    console.log('Fixed API route');
} else {
    console.log('Target not found!');
}
