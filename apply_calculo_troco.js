const fs = require('fs');
const path = 'firebase/public/js/components/calculoTroco.js';
let content = fs.readFileSync(path, 'utf8');

// 1. Add HTML: Custom Autocomplete Input + New Partner Button + Média Row + Alert
content = content.replace(/(<h3[^>]*>Par.*?metros do Evento<\/h3>\s*<div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 0\.5rem;">)/, `<h3 style="margin: 0 0 0.8rem 0; font-size: 0.95rem; color: var(--text-color);">Parâmetros do Evento</h3>
          
          <div style="margin-bottom: 0.8rem;">
            <div class="input-group" style="margin-bottom: 0;">
              <label style="font-size: 0.75rem; margin-bottom: 2px;">Parceiro / Cliente</label>
              <div style="display: flex; gap: 0.3rem;">
                <div style="position: relative; flex: 1;">
                  <input type="text" id="ct-partnerInput" style="padding: 0.35rem 0.5rem; font-size: 0.85rem; width: 100%; box-sizing: border-box; border-radius: 4px; border: 1px solid var(--border-color); background: var(--bg-surface); color: var(--text-color);" placeholder="Digite para buscar..." autocomplete="off">
                  <div id="ct-partnerAutocomplete" class="autocomplete-list" style="display:none; position:absolute; top:100%; left:0; right:0; z-index:100; max-height:200px; overflow-y:auto; background:var(--bg-surface); border:1px solid var(--border-color); border-radius:4px; box-shadow:0 4px 6px rgba(0,0,0,0.1);"></div>
                </div>
                <button type="button" onclick="if(window.clientesModule) clientesModule.openCreateModal();" style="padding: 0 0.5rem; background: var(--bg-surface); border: 1px solid var(--border-color); border-radius: 4px; color: var(--primary); font-weight: bold; cursor: pointer; font-size: 1.2rem; display: flex; align-items: center; justify-content: center;" title="Adicionar Novo Parceiro">+</button>
              </div>
            </div>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 0.5rem;">`);

content = content.replace(/(<td[^>]+id="ct-mediaCaixa">[^<]+<\/td>\s*<\/tr>\s*<\/tfoot>\s*<\/table>\s*<\/div>)/, `<td style="text-align: right; padding: 0.5rem 0.6rem; background: #4472c4; color: white; font-size: 0.85rem;" id="ct-mediaCaixa">R$ 0,00</td>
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

// 2. Add properties & init
content = content.replace(/init\(\) {\s*this\.renderView\(\);\s*this\.bindEvents\(\);\s*this\.calculate\(\);\s*},/, `_selectedPartnerAverage: null,
  _clientsList: [],
  
  init() {
    this.renderView();
    this.bindEvents();
    this.loadPartners();
    this.calculate();
  },`);

// 3. Add loadPartners and onPartnerChange methods
content = content.replace(/calculate\(\) {/, `loadPartners() {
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
  },

  async onPartnerChange(partnerId) {
    if (!partnerId) {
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
        const res = await app.apiRequest(\`/api/clients/\${partnerId}/assemblies\`);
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

// 4. Update renderResults to show/hide and calculate Alert
content = content.replace(/document\.getElementById\('ct-mediaCaixa'\)\.textContent = formatR\(mediaCaixaSum\);\s*\/\/ Store last results/, `document.getElementById('ct-mediaCaixa').textContent = formatR(mediaCaixaSum);
      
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

// 5. Default states on empty input
content = content.replace(/document\.getElementById\('ct-mediaCaixa'\)\.textContent = 'R\$ 0,00';\s*this\._lastTotalTroco = 0;/, `document.getElementById('ct-mediaCaixa').textContent = 'R$ 0,00';
        const pa = document.getElementById('ct-partnerAlert');
        if (pa) pa.style.display = 'none';
        this._lastTotalTroco = 0;`);

// 6. Auto-select partner in openCreateModal
content = content.replace(/this\.reloadClientsDropdown\(\);\s*setTimeout/, `const partnerInput = document.getElementById('ct-partnerInput');
    let selectedPartner = null;
    if (partnerInput && partnerInput.value) {
        const match = partnerInput.value.match(/- ID:(.+)$/);
        if (match) selectedPartner = match[1];
    }
    this.reloadClientsDropdown(selectedPartner);

    setTimeout`);

fs.writeFileSync(path, content, 'utf8');
console.log('Script concluded.');
