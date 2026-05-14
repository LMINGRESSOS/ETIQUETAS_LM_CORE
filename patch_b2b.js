const fs = require('fs');

let content = fs.readFileSync('firebase/public/js/components/b2b.js', 'utf8');
content = content.replace(
    /this\.setPresetFilter\('ano'\);\s*\}\s*\}/,
    `this.setPresetFilter('ano');
        }
    },

    editCurrentPartner() {
        if (!this.partnerId) return;
        let client = null;
        if (window.clientesModule && clientesModule.clientsData) {
            client = clientesModule.clientsData.find(c => c.id === this.partnerId);
        }
        if (client) {
            clientesModule.openEditModal(client);
        } else {
            clientesModule.openEditModal({ id: this.partnerId, name: this.partnerName, cities: '' });
        }
    }`
);
fs.writeFileSync('firebase/public/js/components/b2b.js', content);
console.log('patched b2b.js');
