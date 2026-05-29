const fs = require('fs');
const path = 'firebase/public/js/components/calculoTroco.js';
let content = fs.readFileSync(path, 'utf8');

let modified = false;

// 1. Replace HTML
const htmlRegex = /(<label style="font-size: 0\.75rem; margin-bottom: 2px;">Parceiro \/ Cliente<\/label>\s*)<input type="text" id="ct-partnerInput"[^>]*>\s*<datalist id="ct-partnerDatalist"><\/datalist>/s;
if (htmlRegex.test(content)) {
    const replacement = `$1<div style="display: flex; gap: 0.3rem;">
    <div style="position: relative; flex: 1;">
      <input type="text" id="ct-partnerInput" style="padding: 0.35rem 0.5rem; font-size: 0.85rem; width: 100%; box-sizing: border-box; border-radius: 4px; border: 1px solid var(--border-color); background: var(--bg-surface); color: var(--text-color);" placeholder="Digite para buscar..." autocomplete="off">
      <div id="ct-partnerAutocomplete" class="autocomplete-list" style="display:none; position:absolute; top:100%; left:0; right:0; z-index:100; max-height:200px; overflow-y:auto; background:var(--bg-surface); border:1px solid var(--border-color); border-radius:4px; box-shadow:0 4px 6px rgba(0,0,0,0.1);"></div>
    </div>
    <button type="button" onclick="if(window.clientesModule) clientesModule.openCreateModal();" style="padding: 0 0.5rem; background: var(--bg-surface); border: 1px solid var(--border-color); border-radius: 4px; color: var(--primary); font-weight: bold; cursor: pointer; font-size: 1.2rem; display: flex; align-items: center; justify-content: center;" title="Adicionar Novo Parceiro">+</button>
  </div>`;
    content = content.replace(htmlRegex, replacement);
    modified = true;
    console.log('1. Match found');
} else {
    console.log('1. NOT FOUND');
}

// 2. loadPartners -> remove datalist population and add event listeners
const loadPartnersRegex = /loadPartners\(\) \{.*?\}\)\.catch\(err => \{.*?\}\);\s*\}/s;
if (loadPartnersRegex.test(content)) {
    const replacement = `loadPartners() {
    app.apiRequest('/api/clients').then(res => res.json()).then(clients => {
      this._clientsList = clients;
      const input = document.getElementById('ct-partnerInput');
      const dropdown = document.getElementById('ct-partnerAutocomplete');
      
      if (!input || !dropdown) return;
      
      input.addEventListener('input', (e) => {
          const val = e.target.value.toLowerCase().trim();
          dropdown.innerHTML = '';
          
          if (!val) {
              dropdown.style.display = 'none';
              this.onPartnerChange(null);
              return;
          }

          const matches = this._clientsList.filter(c => c.name.toLowerCase().includes(val) || c.id.toLowerCase().includes(val));
          
          if (matches.length > 0) {
              matches.forEach(c => {
                  const div = document.createElement('div');
                  div.style.padding = '0.5rem';
                  div.style.cursor = 'pointer';
                  div.style.borderBottom = '1px solid var(--border-color)';
                  div.style.fontSize = '0.85rem';
                  div.innerHTML = \`\${c.name} <small style="color:var(--text-muted)">- ID:\${c.id}</small>\`;
                  
                  div.onmouseover = () => div.style.background = 'var(--bg-color)';
                  div.onmouseout = () => div.style.background = 'transparent';
                  
                  div.onclick = () => {
                      input.value = \`\${c.name} - ID:\${c.id}\`;
                      dropdown.style.display = 'none';
                      this.onPartnerChange(c.id);
                  };
                  dropdown.appendChild(div);
              });
              dropdown.style.display = 'block';
          } else {
              dropdown.style.display = 'none';
          }
      });
      
      // close dropdown on blur
      document.addEventListener('click', (e) => {
          if (!input.contains(e.target) && !dropdown.contains(e.target)) {
              dropdown.style.display = 'none';
          }
      });
      
    }).catch(err => {
      console.error('Erro ao carregar parceiros', err);
    });
  }`;
    content = content.replace(loadPartnersRegex, replacement);
    modified = true;
    console.log('2. Match found');
} else {
    console.log('2. NOT FOUND');
}

// 3. onPartnerChange -> Accept partnerId as argument
const onPartnerChangeRegex = /async onPartnerChange\(\) \{.*?if \(\!partnerId\) \{/s;
if (onPartnerChangeRegex.test(content)) {
    const replacement = `async onPartnerChange(partnerId) {
    if (!partnerId) {`;
    content = content.replace(onPartnerChangeRegex, replacement);
    modified = true;
    console.log('3. Match found');
} else {
    console.log('3. NOT FOUND');
}

if (modified) {
    fs.writeFileSync(path, content, 'utf8');
    console.log('Script concluded and file updated.');
} else {
    console.log('Script concluded but no changes were made.');
}
