const fs = require('fs');
let html = fs.readFileSync('public/index.html', 'utf8');
const button = `        <button class="nav-item" data-view="calendario" onclick="app.switchTab('calendario')">
          <span class="nav-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
          </span> <span class="nav-item-text">Calendário</span>
        </button>\n`;
html = html.replace('        <button class="nav-item" data-view="blacklist"', button + '        <button class="nav-item" data-view="blacklist"');
fs.writeFileSync('public/index.html', html, 'utf8');
