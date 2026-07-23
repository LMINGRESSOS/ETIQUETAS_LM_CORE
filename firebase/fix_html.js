const fs = require('fs');
let html = fs.readFileSync('public/index.html', 'utf8');
const calBlock = fs.readFileSync('cal_block.html', 'utf8');

const target = '      <!-- View: Usuários (apenas Master) -->\r\n      <div id="usersView"';
const target2 = '      <!-- View: Usuários (apenas Master) -->\n      <div id="usersView"';

if (html.includes(target)) {
    html = html.replace(target, calBlock + '\n\n' + target);
} else if (html.includes(target2)) {
    html = html.replace(target2, calBlock + '\n\n' + target2);
} else {
    console.error("Target string not found in index.html!");
}

fs.writeFileSync('public/index.html', html, 'utf8');
console.log("Done.");
