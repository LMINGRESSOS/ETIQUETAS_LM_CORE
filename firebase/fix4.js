const fs = require('fs');
let c = fs.readFileSync('public/js/app.js', 'utf8');

c = c.replace(/document\.getElementById\('filterUserContainer'\)\.classList\.remove\('hidden'\);/g, "const filterUserContainer = document.getElementById('filterUserContainer'); if (filterUserContainer) filterUserContainer.classList.remove('hidden');");
c = c.replace(/document\.getElementById\('filterUserContainer'\)\.classList\.add\('hidden'\);/g, "const filterUserContainer = document.getElementById('filterUserContainer'); if (filterUserContainer) filterUserContainer.classList.add('hidden');");

fs.writeFileSync('public/js/app.js', c);
console.log("Fixed filterUserContainer error!");
