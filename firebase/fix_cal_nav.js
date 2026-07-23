const fs = require('fs');
let html = fs.readFileSync('public/index.html', 'utf8');

if (!html.includes('data-view="calendario"')) {
  const calTab = `
        <button class="nav-item" data-view="calendario" onclick="app.switchTab('calendario')">
          <span class="nav-icon"><i class="fas fa-calendar-alt"></i></span>
          <span class="nav-item-text">Calendário</span>
        </button>
  `;
  html = html.replace(
    '<button class="nav-item" data-view="etiqueta"',
    calTab + '      <button class="nav-item" data-view="etiqueta"'
  );
  fs.writeFileSync('public/index.html', html, 'utf8');
  console.log('nav-item added');
} else {
  console.log('already exists');
}
