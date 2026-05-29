const fs = require('fs');
const path = 'firebase/public/js/components/calculoTroco.js';
let content = fs.readFileSync(path, 'utf8');

// 1. Add HTML for Partner Select
const htmlTarget = `<div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 0.5rem;">
            <div class="input-group" style="margin-bottom: 0;">
              <label style="font-size: 0.75rem; margin-bottom: 2px;">Fluxo Espécie</label>`;
const htmlReplacement = `<div style="margin-bottom: 0.8rem;">
            <div class="input-group" style="margin-bottom: 0;">
              <label style="font-size: 0.75rem; margin-bottom: 2px;">Parceiro / Cliente</label>
              <select id="ct-partnerSelect" style="padding: 0.35rem 0.5rem; font-size: 0.85rem;" onchange="calculoTrocoModule.onPartnerChange()">
                <option value="">Carregando...</option>
              </select>
            </div>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 0.5rem;">
            <div class="input-group" style="margin-bottom: 0;">
              <label style="font-size: 0.75rem; margin-bottom: 2px;">Fluxo Espécie</label>`;
content = content.replace(htmlTarget, htmlReplacement);

// 2. Add Media Parceiro HTML to table
const tableRowTarget = `<td style="text-align: right; padding: 0.5rem 0.6rem; background: #4472c4; color: white; font-size: 0.85rem;" id="ct-mediaCaixa">R$ 0,00</td>
                </tr>
              </tfoot>
            </table>
  
          </div>`;
const tableRowReplacement = `<td style="text-align: right; padding: 0.5rem 0.6rem; background: #4472c4; color: white; font-size: 0.85rem;" id="ct-mediaCaixa">R$ 0,00</td>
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
  
          </div>`;
content = content.replace(tableRowTarget, tableRowReplacement);

// 3. Add to init()
const initTarget = `  init() {
    this.renderView();
    this.bindEvents();
    this.calculate();
  },`;
const initReplacement = `  _selectedPartnerAverage: null,
  
  init() {
    this.renderView();
    this.bindEvents();
    this.loadPartners();
    this.calculate();
  },`;
content = content.replace(initTarget, initReplacement);

// 4. Add methods to module
const methodsTarget = `  calculate() {`;
const methodsReplacement = `  loadPartners() {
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

  calculate() {`;
content = content.replace(methodsTarget, methodsReplacement);

// 5. Update renderResults to show/hide and calculate Alert
const renderResTarget = `      document.getElementById('ct-mediaRepo').textContent = formatR(mediaRepoSum);
      document.getElementById('ct-mediaCaixa').textContent = formatR(mediaCaixaSum);
  
      // Store last results and totTroco for creating montagem`;
const renderResReplacement = `      document.getElementById('ct-mediaRepo').textContent = formatR(mediaRepoSum);
      document.getElementById('ct-mediaCaixa').textContent = formatR(mediaCaixaSum);
      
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
  
      // Store last results and totTroco for creating montagem`;
content = content.replace(renderResTarget, renderResReplacement);

// 6. Default states on empty input
const emptyStateTarget = `      if (!b3Raw.trim()) {
        const tbody = document.getElementById('ct-resultsBody');
        if (tbody) tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; color: #ef4444; font-weight: bold; padding: 1rem;">Preencha o Fluxo Espécie para ver a simulação.</td></tr>';
        document.getElementById('ct-totalTroco').textContent = 'R$ 0,00';
        document.getElementById('ct-mediaRepo').textContent = 'R$ 0,00';
        document.getElementById('ct-mediaCaixa').textContent = 'R$ 0,00';
        this._lastTotalTroco = 0;`;
const emptyStateReplacement = `      if (!b3Raw.trim()) {
        const tbody = document.getElementById('ct-resultsBody');
        if (tbody) tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; color: #ef4444; font-weight: bold; padding: 1rem;">Preencha o Fluxo Espécie para ver a simulação.</td></tr>';
        document.getElementById('ct-totalTroco').textContent = 'R$ 0,00';
        document.getElementById('ct-mediaRepo').textContent = 'R$ 0,00';
        document.getElementById('ct-mediaCaixa').textContent = 'R$ 0,00';
        const pa = document.getElementById('ct-partnerAlert');
        if (pa) pa.style.display = 'none';
        this._lastTotalTroco = 0;`;
content = content.replace(emptyStateTarget, emptyStateReplacement);

// 7. Auto-select partner in openCreateModal
const openModalTarget = `    modal.style.display = 'flex';
    
    this.reloadClientsDropdown();

    setTimeout(() => document.getElementById('ct-modalEventName').focus(), 100);`;
const openModalReplacement = `    modal.style.display = 'flex';
    
    const partnerSelect = document.getElementById('ct-partnerSelect');
    const selectedPartner = partnerSelect ? partnerSelect.value : null;
    this.reloadClientsDropdown(selectedPartner);

    setTimeout(() => document.getElementById('ct-modalEventName').focus(), 100);`;
content = content.replace(openModalTarget, openModalReplacement);

fs.writeFileSync(path, content, 'utf8');
console.log('Script concluded.');
