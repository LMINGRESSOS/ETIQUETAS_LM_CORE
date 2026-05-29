const fs = require('fs');
const path = 'firebase/public/js/components/calculoTroco.js';
let content = fs.readFileSync(path, 'utf8');

// 1. Replace the input for ct-b8 with checkboxes and hidden input
const b8Regex = /<div class="input-group" style="margin-bottom: 0;">\s*<label style="font-size: 0\.75rem; margin-bottom: 2px;">Vlr Bilhet\. \(R\$\)<\/label>\s*<input type="number" id="ct-b8" value="0" min="0" step="0\.01" style="padding: 0\.35rem 0\.5rem; font-size: 0\.85rem;">\s*<\/div>/;
const b8Replacement = `<div class="input-group" style="margin-bottom: 0;">
              <label style="font-size: 0.75rem; margin-bottom: 2px;">Vlr Bilhet. (R$)</label>
              <div style="display: flex; gap: 0.5rem; align-items: center; height: 1.5rem; margin-top: 0.2rem;">
                <label style="font-size: 0.85rem; display: flex; align-items: center; gap: 0.2rem; cursor: pointer;"><input type="checkbox" class="ct-chk-b8" value="5" onchange="document.getElementById('ct-b8').value=this.checked?5:0; if(this.checked)document.querySelectorAll('.ct-chk-b8[value=\\'10\\']')[0].checked=false; calculoTrocoModule.calculate()"> 5</label>
                <label style="font-size: 0.85rem; display: flex; align-items: center; gap: 0.2rem; cursor: pointer;"><input type="checkbox" class="ct-chk-b8" value="10" onchange="document.getElementById('ct-b8').value=this.checked?10:0; if(this.checked)document.querySelectorAll('.ct-chk-b8[value=\\'5\\']')[0].checked=false; calculoTrocoModule.calculate()"> 10</label>
                <input type="number" id="ct-b8" value="0" min="0" step="0.01" style="display:none;">
              </div>
            </div>`;

if (content.match(b8Regex)) {
    content = content.replace(b8Regex, b8Replacement);
    console.log('Replaced b8');
} else {
    console.log('Regex b8 NOT MATCHED!');
}

// 2. Replace the input for ct-b9 with checkboxes and hidden input
const b9Regex = /<div class="input-group" style="margin-bottom: 0;">\s*<label style="font-size: 0\.75rem; margin-bottom: 2px;">Vlr Estac\. \(R\$\)<\/label>\s*<input type="number" id="ct-b9" value="0" min="0" step="0\.01" style="padding: 0\.35rem 0\.5rem; font-size: 0\.85rem;">\s*<\/div>/;
const b9Replacement = `<div class="input-group" style="margin-bottom: 0;">
              <label style="font-size: 0.75rem; margin-bottom: 2px;">Vlr Estac. (R$)</label>
              <div style="display: flex; gap: 0.5rem; align-items: center; height: 1.5rem; margin-top: 0.2rem;">
                <label style="font-size: 0.85rem; display: flex; align-items: center; gap: 0.2rem; cursor: pointer;"><input type="checkbox" class="ct-chk-b9" value="5" onchange="document.getElementById('ct-b9').value=this.checked?5:0; if(this.checked)document.querySelectorAll('.ct-chk-b9[value=\\'10\\']')[0].checked=false; calculoTrocoModule.calculate()"> 5</label>
                <label style="font-size: 0.85rem; display: flex; align-items: center; gap: 0.2rem; cursor: pointer;"><input type="checkbox" class="ct-chk-b9" value="10" onchange="document.getElementById('ct-b9').value=this.checked?10:0; if(this.checked)document.querySelectorAll('.ct-chk-b9[value=\\'5\\']')[0].checked=false; calculoTrocoModule.calculate()"> 10</label>
                <input type="number" id="ct-b9" value="0" min="0" step="0.01" style="display:none;">
              </div>
            </div>`;

if (content.match(b9Regex)) {
    content = content.replace(b9Regex, b9Replacement);
    console.log('Replaced b9');
} else {
    console.log('Regex b9 NOT MATCHED!');
}

// 3. Add reset logic to confirmCreateMontagem
const resetTarget = `for (const [id, val] of Object.entries(defaultValues)) {
          const el = document.getElementById(id);
          if (el) el.value = val;
        }`;
const resetReplacement = `for (const [id, val] of Object.entries(defaultValues)) {
          const el = document.getElementById(id);
          if (el) el.value = val;
        }
        document.querySelectorAll('.ct-chk-b8, .ct-chk-b9').forEach(c => c.checked = false);
        const pInput = document.getElementById('ct-partnerInput');
        if (pInput) {
            pInput.value = '';
            delete pInput.dataset.partnerId;
            calculoTrocoModule.onPartnerChange(null);
        }`;

if (content.includes(resetTarget)) {
    content = content.replace(resetTarget, resetReplacement);
    console.log('Added reset logic');
} else {
    console.log('Reset logic target NOT MATCHED!');
}

fs.writeFileSync(path, content, 'utf8');
console.log('Done!');
