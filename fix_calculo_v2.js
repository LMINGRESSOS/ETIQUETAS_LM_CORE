const fs = require('fs');
const path = 'firebase/public/js/components/calculoTroco.js';
let content = fs.readFileSync(path, 'utf8');

let modified = false;

// 1. Add HTML for Partner Select
const htmlRegex = /(<h3[^>]+>Par[^<]+<\/h3>\s*<div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 0\.5rem;">)/;
if (htmlRegex.test(content)) {
    content = content.replace(htmlRegex, `<h3 style="margin: 0 0 0.8rem 0; font-size: 0.95rem; color: var(--text-color);">Parâmetros do Evento</h3>
          
          <div style="margin-bottom: 0.8rem;">
            <div class="input-group" style="margin-bottom: 0;">
              <label style="font-size: 0.75rem; margin-bottom: 2px;">Parceiro / Cliente</label>
              <select id="ct-partnerSelect" style="padding: 0.35rem 0.5rem; font-size: 0.85rem;" onchange="calculoTrocoModule.onPartnerChange()">
                <option value="">Carregando...</option>
              </select>
            </div>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 0.5rem;">`);
    console.log('1. Match found');
    modified = true;
} else {
    console.log('1. NOT FOUND');
}

// 2. Add Media Parceiro HTML to table
const tableRowRegex = /(<td[^>]+id="ct-mediaCaixa">[^<]+<\/td>\s*<\/tr>\s*<\/tfoot>\s*<\/table>\s*<\/div>)/;
if (tableRowRegex.test(content)) {
    content = content.replace(tableRowRegex, `<td style="text-align: right; padding: 0.5rem 0.6rem; background: #4472c4; color: white; font-size: 0.85rem;" id="ct-mediaCaixa">R$ 0,00</td>
                </tr>
                <tr id="ct-mediaParceiroRow" style="display: none;">
                  <td style="padding: 0.5rem 0.6rem; background: #8e44ad; color: white; text-align: center; font-size: 0.85rem;" colspan="3">Média Parceiro</td>
                  <td style="text-align: right; padding: 0.5rem 0.6rem; background: #8e44ad; color: white; font-size: 0.85rem;" id="ct-mediaParceiro">R$ 0,00</td>
                </tr>
              </tfoot>
            </table>
            
            <div id="ct-partnerAlert" style="display: none; background-color: rgba(239, 68, 68, 0.1); border: 1px solid var(--error-color); color: var(--error-color); padding: 0.8rem; border-radius: 8px; margin-top: 1rem; font-size: 0.9rem; font-weight: 500; align-items: center; gap: 0.5rem;">
              &#9888;&#65039; Atenção: A média simulada por caixa está MENOR que a média histórica deste parceiro!
            </div>
  
          </div>`);
    console.log('2. Match found');
    modified = true;
} else {
    console.log('2. NOT FOUND');
}

// 3. Add to init()
const initRegex = /(init\(\) {\s*this\.renderView\(\);\s*this\.bindEvents\(\);\s*this\.calculate\(\);\s*},)/;
if (initRegex.test(content)) {
    content = content.replace(initRegex, `_selectedPartnerAverage: null,
  
  init() {
    this.renderView();
    this.bindEvents();
    this.loadPartners();
    this.calculate();
  },`);
    console.log('3. Match found');
    modified = true;
} else {
    console.log('3. NOT FOUND');
}

// 4. Add methods to module
const methodsRegex = /(calculate\(\) {)/;
if (methodsRegex.test(content)) {
    content = content.replace(methodsRegex, `loadPartners() {
    app.apiRequest('/api/clients').then(res => res.json()).then(clients => {
      const select = document.getElementById('ct-partnerSelect');
      if (select) {
        select.innerHTML = '<option value="">Nenhum</option>';
        clients.forEach(c => {
          const opt = document.createElement('option');
          opt.value = c.id;
          opt.textContent = c.name;
          select.appendChild(opt);
        });
      }
    }).catch(err => {
      console.error('Erro ao carregar parceiros', err);
      const select = document.getElementById('ct-partnerSelect');
      if (select) select.innerHTML = '<option value="">Erro ao carregar</option>';
    });
  },

  async onPartnerChange() {
    const select = document.getElementById('ct-partnerSelect');
    if (!select || !select.value) {
      this._selectedPartnerAverage = null;
      document.getElementById('ct-mediaParceiroRow').style.display = 'none';
      document.getElementById('ct-partnerAlert').style.display = 'none';
      this.calculate();
      return;
    }
    
    document.getElementById('ct-mediaParceiroRow').style.display = '';
    document.getElementById('ct-mediaParceiro').textContent = 'Carregando...';
    document.getElementById('ct-partnerAlert').style.display = 'none';

    try {
        const res = await app.apiRequest(\`/api/clients/\${select.value}/assemblies\`);
        const assemblies = await res.json();
        
        const totalValue = assemblies.reduce((sum, a) => sum + (parseFloat(a.total_value) || 0), 0);
        let totalBlocos = 0;
        assemblies.forEach(a => {
            if (a.event_parameters) {
                try {
                    const params = JSON.parse(a.event_parameters);
                    totalBlocos += (params.estacionamento || 0) + (params.caixas_duo || 0) + (params.caixas_kilo || 0) + (params.bilheteria || 0);
                } catch(e) {}
            }
        });
        
        this._selectedPartnerAverage = totalBlocos > 0 ? (totalValue / totalBlocos) : 0;
        this.calculate();
    } catch (err) {
        console.error('Erro ao buscar médias do parceiro', err);
        this._selectedPartnerAverage = null;
        document.getElementById('ct-mediaParceiroRow').style.display = 'none';
        this.calculate();
    }
  },

  calculate() {`);
    console.log('4. Match found');
    modified = true;
} else {
    console.log('4. NOT FOUND');
}

// 5. Update renderResults to show/hide and calculate Alert
const renderResRegex = /(document\.getElementById\('ct-mediaCaixa'\)\.textContent = formatR\(mediaCaixaSum\);\s*\/\/ Store last results)/;
if (renderResRegex.test(content)) {
    content = content.replace(renderResRegex, `document.getElementById('ct-mediaCaixa').textContent = formatR(mediaCaixaSum);
      
      const partnerAlert = document.getElementById('ct-partnerAlert');
      if (this._selectedPartnerAverage !== null) {
          document.getElementById('ct-mediaParceiroRow').style.display = '';
          document.getElementById('ct-mediaParceiro').textContent = formatR(this._selectedPartnerAverage);
          
          if (mediaCaixaSum > 0 && mediaCaixaSum < this._selectedPartnerAverage) {
              partnerAlert.style.display = 'flex';
          } else {
              partnerAlert.style.display = 'none';
          }
      } else {
          document.getElementById('ct-mediaParceiroRow').style.display = 'none';
          if (partnerAlert) partnerAlert.style.display = 'none';
      }
  
      // Store last results`);
    console.log('5. Match found');
    modified = true;
} else {
    console.log('5. NOT FOUND');
}

// 6. Default states on empty input
const emptyStateRegex = /(document\.getElementById\('ct-mediaCaixa'\)\.textContent = 'R\$ 0,00';\s*this\._lastTotalTroco = 0;)/;
if (emptyStateRegex.test(content)) {
    content = content.replace(emptyStateRegex, `document.getElementById('ct-mediaCaixa').textContent = 'R$ 0,00';
        const pa = document.getElementById('ct-partnerAlert');
        if (pa) pa.style.display = 'none';
        this._lastTotalTroco = 0;`);
    console.log('6. Match found');
    modified = true;
} else {
    console.log('6. NOT FOUND');
}

// 7. Auto-select partner in openCreateModal
const openModalRegex = /(this\.reloadClientsDropdown\(\);\s*setTimeout)/;
if (openModalRegex.test(content)) {
    content = content.replace(openModalRegex, `const partnerSelect = document.getElementById('ct-partnerSelect');
    const selectedPartner = partnerSelect ? partnerSelect.value : null;
    this.reloadClientsDropdown(selectedPartner);

    setTimeout`);
    console.log('7. Match found');
    modified = true;
} else {
    console.log('7. NOT FOUND');
}

if (modified) {
    fs.writeFileSync(path, content, 'utf8');
    console.log('Script concluded and file updated.');
} else {
    console.log('Script concluded but no changes were made.');
}
