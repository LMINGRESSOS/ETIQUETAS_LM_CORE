const fs = require('fs');
const path = 'firebase/public/js/components/calculoTroco.js';
let content = fs.readFileSync(path, 'utf8');

// 1. Hide ID from input value and store in dataset
content = content.replace(/input\.value = \`\$\\{c\.name\\} - ID:\$\\{c\.id\\}\`;/g, `input.value = c.name;
                      input.dataset.partnerId = c.id;`);

// 2. Clear dataset when user types
content = content.replace(/const val = e\.target\.value\.toLowerCase\(\)\.trim\(\);/g, `const val = e.target.value.toLowerCase().trim();
          delete input.dataset.partnerId;`);

// 3. openCreateModal to read from dataset instead of regex
const openModalRegex = /const partnerInput = document\.getElementById\('ct-partnerInput'\);\s*let selectedPartner = null;\s*if \(partnerInput && partnerInput\.value\) \{\s*const match = partnerInput\.value\.match\(.*?\);\s*if \(match\) selectedPartner = match\[1\];\s*\}/s;
content = content.replace(openModalRegex, `const partnerInput = document.getElementById('ct-partnerInput');
    let selectedPartner = partnerInput ? partnerInput.dataset.partnerId : null;`);

fs.writeFileSync(path, content, 'utf8');
console.log('Script concluded and IDs hidden.');
