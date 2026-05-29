const fs = require('fs');
const path = 'firebase/public/js/components/calculoTroco.js';
let content = fs.readFileSync(path, 'utf8');

let modified = false;

// 1. HTML Update
const htmlRegex = /(<select id="ct-partnerSelect".*?>\s*<option value="">.*?<\/option>\s*<\/select>)/s;
if (htmlRegex.test(content)) {
    content = content.replace(htmlRegex, `<input type="text" id="ct-partnerInput" list="ct-partnerDatalist" style="padding: 0.35rem 0.5rem; font-size: 0.85rem;" placeholder="Digite para buscar..." autocomplete="off" onchange="calculoTrocoModule.onPartnerChange()">
              <datalist id="ct-partnerDatalist"></datalist>`);
    modified = true;
    console.log('1. Match found');
} else {
    console.log('1. NOT FOUND');
}

// 2. loadPartners Update
const loadPartnersRegex = /(loadPartners\(\) {.*?)(  async onPartnerChange\(\) {)/s;
if (loadPartnersRegex.test(content)) {
    content = content.replace(loadPartnersRegex, `loadPartners() {
    app.apiRequest('/api/clients').then(res => res.json()).then(clients => {
      this._clientsList = clients;
      const datalist = document.getElementById('ct-partnerDatalist');
      if (datalist) {
        datalist.innerHTML = '';
        clients.forEach(c => {
          const opt = document.createElement('option');
          opt.value = \`\${c.name} - ID:\${c.id}\`;
          datalist.appendChild(opt);
        });
      }
    }).catch(err => {
      console.error('Erro ao carregar parceiros', err);
    });
  },

  async onPartnerChange() {`);
    modified = true;
    console.log('2. Match found');
} else {
    console.log('2. NOT FOUND');
}

// 3. onPartnerChange Update
const onPartnerChangeRegex = /(async onPartnerChange\(\) {).*?(document\.getElementById\('ct-mediaParceiroRow'\)\.style\.display = '';)/s;
if (onPartnerChangeRegex.test(content)) {
    content = content.replace(onPartnerChangeRegex, `async onPartnerChange() {
    const input = document.getElementById('ct-partnerInput');
    
    let partnerId = null;
    if (input && input.value) {
        const match = input.value.match(/- ID:(.+)$/);
        if (match) partnerId = match[1];
    }

    if (!partnerId) {
      this._selectedPartnerAverage = null;
      document.getElementById('ct-mediaParceiroRow').style.display = 'none';
      document.getElementById('ct-partnerAlert').style.display = 'none';
      this.calculate();
      return;
    }
    
    document.getElementById('ct-mediaParceiroRow').style.display = '';`);
    
    // Replace the select.value logic in the try block
    content = content.replace(/const res = await app.apiRequest\(\`\/api\/clients\/\${select\.value}\/assemblies\`\);/g, `const res = await app.apiRequest(\`/api/clients/\${partnerId}/assemblies\`);`);
    
    modified = true;
    console.log('3. Match found');
} else {
    console.log('3. NOT FOUND');
}

// 4. openCreateModal Update
const openModalRegex = /const partnerSelect = document\.getElementById\('ct-partnerSelect'\);\s*const selectedPartner = partnerSelect \? partnerSelect\.value : null;\s*this\.reloadClientsDropdown\(selectedPartner\);/g;
if (openModalRegex.test(content)) {
    content = content.replace(openModalRegex, `const partnerInput = document.getElementById('ct-partnerInput');
    let selectedPartner = null;
    if (partnerInput && partnerInput.value) {
        const match = partnerInput.value.match(/- ID:(.+)$/);
        if (match) selectedPartner = match[1];
    }
    this.reloadClientsDropdown(selectedPartner);`);
    modified = true;
    console.log('4. Match found');
} else {
    console.log('4. NOT FOUND');
}

if (modified) {
    fs.writeFileSync(path, content, 'utf8');
    console.log('Script concluded and file updated.');
} else {
    console.log('Script concluded but no changes were made.');
}
