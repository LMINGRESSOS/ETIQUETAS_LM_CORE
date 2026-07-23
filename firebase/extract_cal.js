const fs = require('fs');
const txt = fs.readFileSync('history.txt', 'utf8');
const lines = txt.split('\n');
let extract = false;
let out = '';
for (let i=0; i<lines.length; i++) {
    if (lines[i].includes('id="calendarioView"')) {
        extract = true;
    }
    if (extract && lines[i].includes('id="usersView"')) {
        extract = false;
    }
    if (extract) {
        if (lines[i].startsWith('+')) {
            out += lines[i].substring(1) + '\n';
        } else if (lines[i].startsWith(' ')) {
            out += lines[i].substring(1) + '\n';
        } else if (lines[i].startsWith('-')) {
            // ignore deleted lines from diff
        }
    }
}
fs.writeFileSync('temp_cal.html', out);
