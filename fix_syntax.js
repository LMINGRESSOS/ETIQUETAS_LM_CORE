const fs = require('fs');
const path = 'firebase/public/js/components/calculoTroco.js';
let content = fs.readFileSync(path, 'utf8');

const target = `    const partnerInput = document.getElementById('ct-partnerInput');
    let selectedPartner = partnerInput ? partnerInput.dataset.partnerId : null;
    this.reloadClientsDropdown(selectedPartner);

      if (select) {`;

const replacement = `    const partnerInput = document.getElementById('ct-partnerInput');
    let selectedPartner = partnerInput ? partnerInput.dataset.partnerId : null;
    this.reloadClientsDropdown(selectedPartner);

    setTimeout(() => document.getElementById('ct-modalEventName').focus(), 100);
  },

  reloadClientsDropdown(selectedId = null) {
    app.apiRequest('/api/clients').then(res => res.json()).then(clients => {
      const select = document.getElementById('ct-modalClientSelect');
      if (select) {`;

if (content.includes(target)) {
    content = content.replace(target, replacement);
    fs.writeFileSync(path, content, 'utf8');
    console.log('Fixed syntax damage');
} else {
    console.log('Target not found!');
}
