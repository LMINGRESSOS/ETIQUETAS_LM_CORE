const calculoTrocoModule = {
  _selectedPartnerAverage: null,
  _selectedLogisticaEvent: null,
  _selectedLogisticaEvents: [],
  _pendingLogisticaMap: new Map(),
  _logisticaEvents: [],
  _logisticaCycle: 'wed_tue',
  _logisticaOffset: 0,
  // Constants from spreadsheet column K
  vars: {
    K6: 200,
    K7: 300,
    K8: 300,
    K9: 300,
    K10: 250,
    K11: 'alto',
    K12: 'medio',
    K13: 'baixo',
    K14: 'muitobaixo',
    K15: 'muitoalto'
  },

  // Aplica +40% sobre o valor do fluxo Alto respeitando o múltiplo de blocagem (sem valores quebrados)
  _scaleMuitoAlto(val, multiple) {
    if (!val || val <= 0) return 0;
    const exactBlocks = Number(((val * 7) / (multiple * 5)).toFixed(8));
    return Math.max(1, Math.round(exactBlocks)) * multiple;
  },

  // Escapa texto para uso seguro em innerHTML e atributos (inclui aspas)
  _esc(v) {
    if (v === null || v === undefined) return '';
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  },

  handleOverride(key, val) {
    if (!this._manualOverrides) this._manualOverrides = {};
    if (val === '' || isNaN(val)) {
      delete this._manualOverrides[key];
    } else {
      this._manualOverrides[key] = parseFloat(val);
    }
    this.calculate();
  },

  init() {
    this._buildFluxoIndex();
    this.renderView();
    this.bindEvents();
    this.loadPartners();
    this.calculate();
  },

  renderView() {
    const container = document.getElementById('calculoTroco-container');
    if (!container) return;

    container.innerHTML = `
      <style>
        #calculoTrocoView > .card,
        #calculoTrocoView > .card:hover {
          transform: none !important;
        }
      </style>
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; align-items: start;">
        <!-- Inputs -->
        <div style="background: var(--bg-card); padding: 1rem; border: 1px solid var(--border-color); border-radius: 8px;">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; margin-bottom: 0.8rem; flex-wrap: wrap;">
            <h3 style="margin: 0; font-size: 0.95rem; color: var(--text-color);">Parâmetros do Evento</h3>
            <button type="button" onclick="calculoTrocoModule.openLogisticaModal()" style="padding: 0.35rem 0.7rem; background: #2563eb; color: #fff; border: none; border-radius: 6px; font-size: 0.78rem; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 0.35rem;">
              📅 Eventos da Semana (Logística)
            </button>
          </div>

          <div id="ct-logisticaSelectedBanner" style="display: none; margin-bottom: 0.8rem; padding: 0.65rem 0.75rem; background: rgba(37, 99, 235, 0.1); border: 1px solid rgba(37, 99, 235, 0.35); border-left: 4px solid #2563eb; border-radius: 6px;">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem;">
              <div style="min-width: 0; flex: 1;">
                <div style="font-size: 0.7rem; font-weight: 700; text-transform: uppercase; color: #2563eb; letter-spacing: 0.03em;">Evento Importado da Logística</div>
                <div id="ct-logisticaBannerName" style="font-size: 0.9rem; font-weight: 700; color: var(--text-color); margin-top: 2px; word-break: break-word;"></div>
                <div id="ct-logisticaBannerMeta" style="font-size: 0.78rem; color: var(--text-secondary); margin-top: 3px;"></div>
                <div id="ct-logisticaBannerProducerAlert" style="display: none; margin-top: 0.5rem;"></div>
              </div>
              <div style="display: flex; gap: 0.35rem; flex-shrink: 0;">
                <button type="button" onclick="calculoTrocoModule.openLogisticaModal()" style="padding: 0.25rem 0.5rem; background: var(--bg-card); color: var(--text-color); border: 1px solid var(--border-color); border-radius: 4px; font-size: 0.75rem; font-weight: 600; cursor: pointer;" title="Selecionar outro evento da semana">Trocar</button>
                <button type="button" onclick="calculoTrocoModule.clearLogisticaSelection()" style="padding: 0.25rem 0.45rem; background: transparent; color: var(--text-secondary); border: 1px solid var(--border-color); border-radius: 4px; font-size: 0.75rem; cursor: pointer;" title="Desvincular evento">&times;</button>
              </div>
            </div>
          </div>
          
          <div style="margin-bottom: 0.8rem;">
            <div class="input-group" style="margin-bottom: 0; position: relative;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 2px;">
                <label style="font-size: 0.75rem; margin-bottom: 0;">Parceiro / Cliente</label>
                <button onclick="calculoTrocoModule.handleNewPartnerClick()" type="button" class="no-cooldown" style="background: transparent; border: none; color: var(--primary-color, #3b82f6); cursor: pointer; font-size: 0.75rem; font-weight: bold; padding: 0;" title="Adicionar novo parceiro">+ Novo Parceiro</button>
              </div>
              <input type="text" id="ct-partnerInput" style="padding: 0.35rem 0.5rem; font-size: 0.85rem;" placeholder="Digite para buscar parceiro..." autocomplete="off">
              <div id="ct-partnerDropdown" style="display:none; position:absolute; top:100%; left:0; right:0; z-index:100; background:var(--bg-card); border:1px solid var(--border-color); border-top:none; border-radius:0 0 8px 8px; max-height:200px; overflow-y:auto; box-shadow:0 8px 24px rgba(0,0,0,0.25);"></div>
            </div>
          </div>

          <div style="margin-bottom: 0.8rem;">
            <label id="ct-maisDiasLabel" title="Ativado somente ao selecionar múltiplos eventos na Logística" style="font-size: 0.8rem; display: flex; align-items: center; gap: 0.4rem; cursor: not-allowed; opacity: 0.55;">
              <input type="checkbox" id="ct-chkMaisDias" disabled onchange="calculoTrocoModule.calculate()">
              <strong>EVENTO COM MAIS DIAS (TROCO ÚNICO GERENTE MONTA NO LOCAL)</strong>
            </label>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 0.5rem;">
            <div class="input-group" style="margin-bottom: 0;">
              <label style="font-size: 0.75rem; margin-bottom: 2px;">Fluxo Espécie</label>
              <input type="text" id="ct-b3" value="Médio" placeholder="Digite..." autocomplete="off" list="fluxoEspecieList" style="padding: 0.35rem 0.5rem; font-size: 0.85rem; color-scheme: dark;">
              <datalist id="fluxoEspecieList">
                <option value="Muito Alto"></option>
                <option value="Alto"></option>
                <option value="Médio"></option>
                <option value="Baixo"></option>
                <option value="Muito Baixo"></option>
              </datalist>
            </div>
            <div class="input-group" style="margin-bottom: 0;">
              <label style="font-size: 0.75rem; margin-bottom: 2px;">Caixas (DUO)</label>
              <input type="number" id="ct-b4" value="0" min="0" style="padding: 0.35rem 0.5rem; font-size: 0.85rem;">
            </div>
            <div class="input-group" style="margin-bottom: 0;">
              <label style="font-size: 0.75rem; margin-bottom: 2px;">Caixas KILO (TAB)</label>
              <input type="number" id="ct-b5" value="0" min="0" style="padding: 0.35rem 0.5rem; font-size: 0.85rem;">
            </div>
          </div>

          <div style="display: grid; grid-template-columns: 1fr 1fr 1fr 1fr; gap: 0.5rem; margin-top: 0.5rem;">
            <div class="input-group" style="margin-bottom: 0;">
              <label style="font-size: 0.75rem; margin-bottom: 2px;">Qtd. Bilheteria</label>
              <input type="number" id="ct-b6" value="0" min="0" style="padding: 0.35rem 0.5rem; font-size: 0.85rem;">
            </div>
            <div class="input-group" style="margin-bottom: 0;">
              <label style="font-size: 0.75rem; margin-bottom: 2px;">Qtd. Estacion.</label>
              <input type="number" id="ct-b7" value="0" min="0" style="padding: 0.35rem 0.5rem; font-size: 0.85rem;">
            </div>
            <div class="input-group" style="margin-bottom: 0;">
              <label style="font-size: 0.75rem; margin-bottom: 2px;">Vlr Bilhet. (R$)</label>
              <div style="display: flex; gap: 0.5rem; align-items: center; height: 1.5rem; margin-top: 0.2rem;">
                <label style="font-size: 0.85rem; display: flex; align-items: center; gap: 0.2rem; cursor: pointer;"><input type="checkbox" class="ct-chk-b8" value="5" onchange="calculoTrocoModule.handleCheckboxChange('b8', 5, this.checked)"> 5</label>
                <label style="font-size: 0.85rem; display: flex; align-items: center; gap: 0.2rem; cursor: pointer;"><input type="checkbox" class="ct-chk-b8" value="10" checked onchange="calculoTrocoModule.handleCheckboxChange('b8', 10, this.checked)"> 10</label>
                <input type="number" id="ct-b8" value="10" min="0" step="0.01" style="display:none;">
              </div>
            </div>
            <div class="input-group" style="margin-bottom: 0;">
              <label style="font-size: 0.75rem; margin-bottom: 2px;">Vlr Estac. (R$)</label>
              <div style="display: flex; gap: 0.5rem; align-items: center; height: 1.5rem; margin-top: 0.2rem;">
                <label style="font-size: 0.85rem; display: flex; align-items: center; gap: 0.2rem; cursor: pointer;"><input type="checkbox" class="ct-chk-b9" value="5" onchange="calculoTrocoModule.handleCheckboxChange('b9', 5, this.checked)"> 5</label>
                <label style="font-size: 0.85rem; display: flex; align-items: center; gap: 0.2rem; cursor: pointer;"><input type="checkbox" class="ct-chk-b9" value="10" checked onchange="calculoTrocoModule.handleCheckboxChange('b9', 10, this.checked)"> 10</label>
                <input type="number" id="ct-b9" value="10" min="0" step="0.01" style="display:none;">
              </div>
            </div>
          </div>

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; margin-top: 0.5rem;">
            <div class="input-group" style="margin-bottom: 0;">
              <label style="font-size: 0.75rem; margin-bottom: 2px;">Moeda quebrada? (1 ou 0.5)</label>
              <input type="number" id="ct-b10" value="1" min="0" step="0.5" style="padding: 0.35rem 0.5rem; font-size: 0.85rem;">
            </div>
            <div class="input-group" style="margin-bottom: 0;">
              <label style="font-size: 0.75rem; margin-bottom: 2px;">Atração FAMOSA?</label>
              <select id="ct-b15" style="padding: 0.35rem 0.5rem; font-size: 0.85rem;">
                <option value="Não">Não</option>
                <option value="Sim">Sim</option>
              </select>
            </div>
          </div>

          <p style="margin: 0.6rem 0 0.3rem 0; font-size: 0.8rem; font-weight: 600; color: var(--text-secondary);">Cardápio demanda mais notas?</p>
          <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.5rem;">
            <div class="input-group" style="margin-bottom: 0;">
              <label style="font-size: 0.7rem; margin-bottom: 2px;">Tipo 1</label>
              <input type="number" id="ct-b11" value="" placeholder="ex: 2" step="0.5" style="padding: 0.35rem 0.5rem; font-size: 0.85rem;">
            </div>
            <div class="input-group" style="margin-bottom: 0;">
              <label style="font-size: 0.7rem; margin-bottom: 2px;">Tipo 2</label>
              <input type="number" id="ct-b12" value="" placeholder="ex: 5" step="0.5" style="padding: 0.35rem 0.5rem; font-size: 0.85rem;">
            </div>
            <div class="input-group" style="margin-bottom: 0;">
              <label style="font-size: 0.7rem; margin-bottom: 2px;">Tipo 3</label>
              <input type="number" id="ct-b13" value="" placeholder="ex: 10" step="0.5" style="padding: 0.35rem 0.5rem; font-size: 0.85rem;">
            </div>
            <div class="input-group" style="margin-bottom: 0;">
              <label style="font-size: 0.7rem; margin-bottom: 2px;">Tipo 4</label>
              <input type="number" id="ct-b14" value="" placeholder="ex: 0.5" step="0.5" style="padding: 0.35rem 0.5rem; font-size: 0.85rem;">
            </div>
            <div class="input-group" style="margin-bottom: 0;">
              <label style="font-size: 0.7rem; margin-bottom: 2px;">Tipo 5</label>
              <input type="number" id="ct-b16" value="" placeholder="ex: 20" step="0.5" style="padding: 0.35rem 0.5rem; font-size: 0.85rem;">
            </div>
            <div class="input-group" style="margin-bottom: 0;">
              <label style="font-size: 0.7rem; margin-bottom: 2px;">Tipo 6</label>
              <input type="number" id="ct-b17" value="" placeholder="ex: 50" step="0.5" style="padding: 0.35rem 0.5rem; font-size: 0.85rem;">
            </div>
          </div>
          <div style="display: flex; gap: 0.5rem; margin-top: 0.8rem;">
            <button id="ct-btnCriarMontagem" onclick="calculoTrocoModule.openCreateModal()" style="flex: 2; padding: 0.6rem; background: #00b050; color: white; border: none; border-radius: 6px; font-size: 0.9rem; font-weight: 700; cursor: pointer; transition: background 0.2s;">📦 Criar Previsão</button>
            <button id="ct-btnClonarMontagem" onclick="calculoTrocoModule.openCloneModal()" style="flex: 1; padding: 0.6rem; background: #3b82f6; color: white; border: none; border-radius: 6px; font-size: 0.9rem; font-weight: 700; cursor: pointer; transition: background 0.2s;">🔄 Clonar Evento</button>
          </div>
        </div>

        <!-- Resultados -->
        <div style="background: var(--bg-card); padding: 1rem; border: 1px solid var(--border-color); border-radius: 8px;">
          <h3 style="margin: 0 0 0.8rem 0; font-size: 0.95rem; color: var(--text-color);">Quantidade Necessária</h3>
          <table style="width: 100%; border-collapse: collapse;">
            <thead>
              <tr>
                <th style="text-align: left; padding: 0.5rem 0.6rem; border-bottom: 2px solid var(--border-color); font-size: 0.8rem;">Tipo</th>
                <th style="text-align: center; padding: 0.5rem 0.6rem; border-bottom: 2px solid var(--border-color); background: rgba(0,0,0,0.8); color: white; font-size: 0.8rem;">Em Blocos</th>
                <th style="text-align: right; padding: 0.5rem 0.6rem; border-bottom: 2px solid var(--border-color); background: #00b050; color: white; font-size: 0.8rem;">Valor Troco</th>
                <th style="text-align: right; padding: 0.5rem 0.6rem; border-bottom: 2px solid var(--border-color); background: #4472c4; color: white; font-size: 0.8rem;">Média Cx</th>
              </tr>
            </thead>
            <tbody id="ct-resultsBody"></tbody>
            <tfoot style="font-weight: bold;">
              <tr>
                <td style="padding: 0.5rem 0.6rem; border-top: 2px solid var(--border-color); background: #00b050; color: white; text-align: center; font-size: 0.85rem;" colspan="2">Total</td>
                <td style="text-align: right; padding: 0.5rem 0.6rem; border-top: 2px solid var(--border-color); background: #00b050; color: white; font-size: 0.85rem;" id="ct-totalTroco">R$ 0,00</td>
                <td style="text-align: right; padding: 0.5rem 0.6rem; border-top: 2px solid var(--border-color); background: #00b050; color: white; font-size: 0.85rem;"></td>
              </tr>
              <tr>
                <td style="padding: 0.5rem 0.6rem; background: #ed7d31; color: white; text-align: center; font-size: 0.85rem;" colspan="3">Média Reposição</td>
                <td style="text-align: right; padding: 0.5rem 0.6rem; background: #ed7d31; color: white; font-size: 0.85rem;" id="ct-mediaRepo">R$ 0,00</td>
              </tr>
              <tr>
                <td style="padding: 0.5rem 0.6rem; background: #4472c4; color: white; text-align: center; font-size: 0.85rem;" colspan="3">Média Caixa</td>
                <td style="text-align: right; padding: 0.5rem 0.6rem; background: #4472c4; color: white; font-size: 0.85rem;" id="ct-mediaCaixa">R$ 0,00</td>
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

        </div>
      </div>
    `;

    // Renderizar modais fora de .card (direto no body) para evitar que .card:hover (transform: translateY)
    // sequestre o position: fixed e faça o modal tremer/pular ao mover o mouse (especialmente com zoom: 90%).
    ['ct-modals-portal', 'ct-clonarModal', 'ct-logisticaModal', 'ct-criarModal', 'ct-sugerirProdutorModal'].forEach(id => {
      const oldEl = document.getElementById(id);
      if (oldEl) oldEl.remove();
    });

    const portal = document.createElement('div');
    portal.id = 'ct-modals-portal';
    portal.innerHTML = `
      <!-- Modal Clonar -->
      <div id="ct-clonarModal" style="display:none; position:fixed; top:0; right:0; bottom:0; left:0; background:rgba(0,0,0,0.6); z-index:9999; justify-content:center; align-items:center; padding: 1rem; box-sizing: border-box;">
        <div style="background: var(--bg-card); border-radius: 10px; padding: 1.5rem; width: 400px; max-width: 100%; max-height: calc(100% - 2rem); overflow-y: auto; box-shadow: 0 10px 40px rgba(0,0,0,0.4);">
          <h3 style="margin: 0 0 1rem 0;">Clonar Evento Anterior</h3>
          <p style="font-size: 0.85rem; color: var(--text-secondary); margin-bottom: 1rem;">Selecione um evento. As quantidades finais de etiquetas (blocos e avulsos) serão importadas, substituindo os cálculos atuais.</p>
          <div class="input-group">
            <label>Busque o Evento (Últimos 7 dias)</label>
            <input type="text" id="ct-modalCloneInput" list="ct-modalCloneDatalist" class="form-control" placeholder="Digite para buscar ou selecione..." style="width: 100%; padding: 0.5rem; border-radius: 6px;" autocomplete="off">
            <datalist id="ct-modalCloneDatalist"></datalist>
          </div>
          <div style="display: flex; gap: 0.5rem; margin-top: 1rem;">
            <button onclick="document.getElementById('ct-clonarModal').style.display='none'" style="flex:1; padding: 0.5rem; background: var(--bg-color); color: var(--text-color); border: 1px solid var(--border-color); border-radius: 6px; cursor: pointer;">Cancelar</button>
            <button onclick="calculoTrocoModule.confirmClone()" style="flex:1; padding: 0.5rem; background: #3b82f6; color: white; border: none; border-radius: 6px; font-weight: 700; cursor: pointer;">Clonar</button>
          </div>
        </div>
      </div>
      
      <!-- Modal Eventos da Semana (Logística) -->
      <div id="ct-logisticaModal" style="display:none; position:fixed; top:0; right:0; bottom:0; left:0; background:rgba(0,0,0,0.65); z-index:9999; justify-content:center; align-items:center; padding: 1rem; box-sizing: border-box;">
        <div style="background: var(--bg-card); border: 1px solid var(--border-color); border-radius: 12px; padding: 1.38rem; width: 748px; max-width: 100%; max-height: calc(100% - 2rem); overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 16px 48px rgba(0,0,0,0.45); box-sizing: border-box;">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.75rem; margin-bottom: 0.75rem; flex-shrink: 0;">
            <div>
              <h3 style="margin: 0; font-size: 1.05rem; color: var(--text-color);">📅 Eventos Previstos da Semana (Logística)</h3>
              <p style="margin: 0.2rem 0 0 0; font-size: 0.8rem; color: var(--text-secondary);">Selecione um ou mais eventos (seleção múltipla ativa automaticamente o modo Evento com Mais Dias).</p>
            </div>
            <button type="button" onclick="calculoTrocoModule.closeLogisticaModal()" style="background: transparent; border: none; color: var(--text-secondary); font-size: 1.35rem; line-height: 1; cursor: pointer; padding: 0.1rem 0.35rem;" title="Fechar">&times;</button>
          </div>

          <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; padding: 0.55rem 0.7rem; background: var(--bg-secondary, rgba(0,0,0,0.12)); border: 1px solid var(--border-color); border-radius: 8px; margin-bottom: 0.65rem; flex-shrink: 0;">
            <div style="display: flex; align-items: center; gap: 0.35rem; flex-wrap: wrap;">
              <button type="button" class="no-cooldown" onclick="calculoTrocoModule.navigateLogisticaWeek(-1)" style="padding: 0.3rem 0.6rem; background: var(--bg-card); color: var(--text-color); border: 1px solid var(--border-color); border-radius: 6px; font-size: 0.8rem; font-weight: 600; cursor: pointer;">◀ Anterior</button>
              <button type="button" class="no-cooldown" id="ct-logisticaTodayBtn" onclick="calculoTrocoModule.navigateLogisticaWeek(0, true)" style="padding: 0.3rem 0.65rem; background: #2563eb; color: #fff; border: none; border-radius: 6px; font-size: 0.8rem; font-weight: 700; cursor: pointer;">Semana Atual</button>
              <button type="button" class="no-cooldown" onclick="calculoTrocoModule.navigateLogisticaWeek(1)" style="padding: 0.3rem 0.6rem; background: var(--bg-card); color: var(--text-color); border: 1px solid var(--border-color); border-radius: 6px; font-size: 0.8rem; font-weight: 700; cursor: pointer;">Próxima ▶</button>
              <span id="ct-logisticaRangeLabel" style="font-size: 0.82rem; font-weight: 700; color: var(--text-color); margin-left: 0.25rem;"></span>
            </div>
            <div style="display: flex; align-items: center; gap: 0.4rem;">
              <select id="ct-logisticaCycleSelect" onchange="calculoTrocoModule.changeLogisticaCycle(this.value)" style="padding: 0.3rem 0.5rem; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-card); color: var(--text-color); font-size: 0.78rem;">
                <option value="wed_tue">Qua a Ter (Operacional)</option>
                <option value="mon_sun">Seg a Dom (Civil)</option>
              </select>
              <button type="button" class="no-cooldown" onclick="calculoTrocoModule.loadLogisticaEvents(true)" style="padding: 0.3rem 0.55rem; background: var(--bg-card); color: var(--text-color); border: 1px solid var(--border-color); border-radius: 6px; font-size: 0.8rem; cursor: pointer;" title="Atualizar lista da Logística">🔄</button>
            </div>
          </div>

          <div style="margin-bottom: 0.65rem; flex-shrink: 0;">
            <input type="text" id="ct-logisticaSearchInput" oninput="calculoTrocoModule.renderLogisticaEventsList()" placeholder="Buscar evento, parceiro ou gerente..." autocomplete="off" style="width: 100%; padding: 0.45rem 0.7rem; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-color); color: var(--text-color); font-size: 0.85rem; box-sizing: border-box;">
          </div>

          <div id="ct-logisticaListContainer" style="flex: 1; min-height: 140px; overflow-y: auto; scrollbar-gutter: stable; overscroll-behavior: contain; display: flex; flex-direction: column; gap: 0.5rem; padding-right: 0.2rem;">
          </div>

          <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap; margin-top: 0.85rem; padding-top: 0.65rem; border-top: 1px solid var(--border-color); flex-shrink: 0;">
            <div id="ct-logisticaSelectionInfo" style="font-size: 0.8rem; color: var(--text-secondary);">
              Nenhum evento marcado.
            </div>
            <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
              <button type="button" onclick="calculoTrocoModule.closeLogisticaModal()" style="padding: 0.45rem 1rem; background: var(--bg-color); color: var(--text-color); border: 1px solid var(--border-color); border-radius: 6px; font-size: 0.85rem; font-weight: 600; cursor: pointer;">Preencher Manualmente / Fechar</button>
              <button type="button" id="ct-logisticaConfirmBtn" disabled onclick="calculoTrocoModule.confirmLogisticaSelection()" style="padding: 0.45rem 1rem; background: #00b050; color: #fff; border: none; border-radius: 6px; font-size: 0.85rem; font-weight: 700; cursor: pointer; opacity: 0.5;">✅ Importar Selecionados</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Modal Criar Montagem -->
      <div id="ct-criarModal" style="display:none; position:fixed; top:0; right:0; bottom:0; left:0; background:rgba(0,0,0,0.6); z-index:9999; justify-content:center; align-items:center; padding: 1rem; box-sizing: border-box;">
        <div style="background: var(--bg-card); border-radius: 10px; padding: 1.5rem; width: 400px; max-width: 100%; max-height: calc(100% - 2rem); overflow-y: auto; box-shadow: 0 10px 40px rgba(0,0,0,0.4);">
          <h3 style="margin: 0 0 1rem 0;">Criar Montagem</h3>
          <div class="input-group">
            <label>Nome do Evento</label>
            <input type="text" id="ct-modalEventName" placeholder="Ex: Show do Roberto Carlos" autocomplete="off" maxlength="100">
          </div>
          <div class="input-group" style="margin-top: 0.5rem;">
            <label>Data do Evento (Opcional)</label>
            <div style="display: flex; gap: 0.3rem; align-items: center;">
              <input type="number" id="ct-modalEventDay" onchange="calculoTrocoModule._refreshManagerSelector()" placeholder="Dia" min="1" max="31" autocomplete="off" style="width: 60px; padding: 0.5rem; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-color); color: var(--text-color); font-family: inherit;">
              <span style="color: var(--text-secondary);">/</span>
              <input type="number" id="ct-modalEventMonth" onchange="calculoTrocoModule._refreshManagerSelector()" placeholder="Mês" min="1" max="12" autocomplete="off" style="width: 60px; padding: 0.5rem; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-color); color: var(--text-color); font-family: inherit;">
              <span style="color: var(--text-secondary);">/</span>
              <input type="number" id="ct-modalEventYear" onchange="calculoTrocoModule._refreshManagerSelector()" placeholder="Ano" autocomplete="off" style="width: 80px; padding: 0.5rem; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-color); color: var(--text-color); font-family: inherit;">
            </div>
          </div>
          <div class="input-group" style="margin-top: 0.5rem;">
            <label>Gerente(s) Responsável(is) (Opcional)</label>
            <div id="ct-modalManagerSelect" style="width: 100%; border-radius: 4px; background: var(--bg-input);"></div>
          </div>
          <div class="input-group" style="margin-top: 0.5rem;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
              <label style="margin: 0;">Cliente B2B Parceiro (Opcional)</label>
              <button onclick="calculoTrocoModule.handleNewPartnerClick()" type="button" class="no-cooldown" style="background: transparent; border: none; color: var(--primary); cursor: pointer; font-size: 0.8rem; font-weight: bold; padding: 0;">+ Novo Parceiro</button>
            </div>
            <select id="ct-modalClientSelect" onchange="calculoTrocoModule.onModalClientSelectChange(this.value)" class="form-control" style="width: 100%; padding: 0.5rem; border-radius: 6px;">
              <option value="">Carregando parceiros...</option>
            </select>
            <div id="ct-modalProducerSuggestionBox" style="display: none; margin-top: 0.45rem;"></div>
          </div>
          <p id="ct-modalError" style="color: #ef4444; font-size: 0.85rem; display: none; margin: 0.5rem 0;"></p>
          <p id="ct-modalResumo" style="font-size: 0.85rem; color: var(--text-secondary); margin: 0.5rem 0;"></p>
          <div style="display: flex; gap: 0.5rem; margin-top: 1rem;">
            <button onclick="calculoTrocoModule.closeCreateModal()" style="flex:1; padding: 0.5rem; background: var(--bg-color); color: var(--text-color); border: 1px solid var(--border-color); border-radius: 6px; cursor: pointer;">Cancelar</button>
            <button onclick="calculoTrocoModule.confirmCreateMontagem()" style="flex:1; padding: 0.5rem; background: #00b050; color: white; border: none; border-radius: 6px; font-weight: 700; cursor: pointer;">Criar</button>
          </div>
        </div>
      </div>

      <!-- Modal Sugerir Criação de Produtor com Dados da Logística -->
      <div id="ct-sugerirProdutorModal" onclick="if(event.target === this) calculoTrocoModule.closeSuggestProducerModal()" style="display:none; position:fixed; top:0; right:0; bottom:0; left:0; background:rgba(0,0,0,0.68); z-index:10050; justify-content:center; align-items:center; padding: 1rem; box-sizing: border-box;">
        <div style="background: var(--bg-card); border: 1px solid var(--border-color); border-radius: 12px; padding: 1.4rem; width: 460px; max-width: 100%; max-height: calc(100% - 2rem); overflow-y: auto; box-shadow: 0 16px 48px rgba(0,0,0,0.5); box-sizing: border-box;">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.75rem; margin-bottom: 0.6rem;">
            <div>
              <h3 style="margin: 0; font-size: 1.05rem; color: var(--text-color);">🏢 Produtor não encontrado no Banco</h3>
              <p style="margin: 0.25rem 0 0 0; font-size: 0.82rem; color: var(--text-secondary); line-height: 1.4;">
                Este produtor ainda não está cadastrado no Core. Deseja criá-lo agora com os dados importados da Logística?
              </p>
            </div>
            <button type="button" class="no-cooldown" onclick="calculoTrocoModule.closeSuggestProducerModal()" style="background: transparent; border: none; color: var(--text-secondary); font-size: 1.35rem; line-height: 1; cursor: pointer; padding: 0.1rem 0.35rem;" title="Fechar">&times;</button>
          </div>

          <div id="ct-suggestProdLogisticaSummary" style="margin-bottom: 0.9rem; padding: 0.6rem 0.75rem; background: rgba(37, 99, 235, 0.08); border: 1px solid rgba(37, 99, 235, 0.3); border-left: 3px solid #2563eb; border-radius: 6px; font-size: 0.78rem; color: var(--text-secondary); line-height: 1.45;">
          </div>

          <div class="input-group" style="margin-bottom: 0.65rem;">
            <label style="font-size: 0.8rem;">Nome da Empresa / Produtor *</label>
            <input type="text" id="ct-suggestProdName" placeholder="Ex: GARAPÃO" autocomplete="off" style="width: 100%; padding: 0.5rem 0.6rem; border-radius: 6px; box-sizing: border-box;">
          </div>

          <div class="input-group" style="margin-bottom: 0.65rem;">
            <label style="font-size: 0.8rem;">Cidades de Atuação</label>
            <input type="text" id="ct-suggestProdCities" placeholder="Ex: VIÇOSA, PONTE NOVA" autocomplete="off" style="width: 100%; padding: 0.5rem 0.6rem; border-radius: 6px; box-sizing: border-box;">
          </div>

          <div class="input-group" style="margin-bottom: 0.65rem;">
            <label style="font-size: 0.8rem;">Fluxo Espécie do Produtor</label>
            <select id="ct-suggestProdFluxo" style="width: 100%; padding: 0.52rem 0.6rem; border-radius: 6px; border: 1px solid var(--border-color); background-color: #171717; color: #f1f5f9; color-scheme: dark; font-size: 0.88rem; box-sizing: border-box;">
              <option value="Muito Alto" style="background-color: #171717; color: #f1f5f9;">Muito Alto</option>
              <option value="Alto" style="background-color: #171717; color: #f1f5f9;">Alto</option>
              <option value="Médio" selected style="background-color: #171717; color: #f1f5f9;">Médio</option>
              <option value="Baixo" style="background-color: #171717; color: #f1f5f9;">Baixo</option>
            </select>
          </div>

          <div class="input-group" style="margin-bottom: 0.5rem;">
            <label style="font-size: 0.8rem;">Observações / Dados da Logística (Opcional)</label>
            <input type="text" id="ct-suggestProdNotes" placeholder="Local de referência, contato, etc." autocomplete="off" style="width: 100%; padding: 0.5rem 0.6rem; border-radius: 6px; box-sizing: border-box;">
          </div>

          <p id="ct-suggestProdError" style="color: #ef4444; font-size: 0.82rem; display: none; margin: 0.5rem 0 0 0;"></p>

          <div style="display: flex; gap: 0.55rem; margin-top: 1.1rem;">
            <button type="button" class="no-cooldown" onclick="calculoTrocoModule.closeSuggestProducerModal()" style="flex: 1; padding: 0.52rem 0.75rem; background: var(--bg-color); color: var(--text-color); border: 1px solid var(--border-color); border-radius: 6px; font-size: 0.85rem; font-weight: 600; cursor: pointer;">Agora não</button>
            <button type="button" id="ct-btnConfirmSuggestProducer" onclick="calculoTrocoModule.confirmCreateSuggestedProducer()" style="flex: 1.4; padding: 0.52rem 0.85rem; background: #00b050; color: #fff; border: none; border-radius: 6px; font-size: 0.85rem; font-weight: 700; cursor: pointer;">✅ Criar Produtor e Vincular</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(portal);
  },

  bindEvents() {
    const inputs = ['ct-b3', 'ct-b4', 'ct-b5', 'ct-b6', 'ct-b7', 'ct-b8', 'ct-b9', 'ct-b10', 'ct-b11', 'ct-b12', 'ct-b13', 'ct-b14', 'ct-b15', 'ct-b16', 'ct-b17'];
    inputs.forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', () => this.calculate());
        el.addEventListener('change', () => this.calculate());
      }
    });

    ['ct-suggestProdName', 'ct-suggestProdCities', 'ct-suggestProdNotes'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            this.confirmCreateSuggestedProducer();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            this.closeSuggestProducerModal();
          }
        });
      }
    });
    
    // Custom autocomplete para Parceiro
    this._bindPartnerAutocomplete();
  },

  _bindPartnerAutocomplete() {
    const input = document.getElementById('ct-partnerInput');
    const dropdown = document.getElementById('ct-partnerDropdown');
    if (!input || !dropdown) return;

    let highlightIndex = -1;

    const showDropdown = (filter) => {
      if (!this._clientsList || this._clientsList.length === 0) {
        dropdown.style.display = 'none';
        return;
      }
      const query = (filter || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
      const filtered = query
        ? this._clientsList.filter(c => c.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(query))
        : this._clientsList;

      if (filtered.length === 0) {
        dropdown.innerHTML = '<div style="padding:0.6rem 0.8rem; font-size:0.85rem; color:var(--text-muted); font-style:italic;">Nenhum parceiro encontrado</div>';
        dropdown.style.display = 'block';
        highlightIndex = -1;
        return;
      }

      highlightIndex = -1;
      dropdown.innerHTML = filtered.map((c, i) => {
        let displayName = this._esc(c.name);
        if (query) {
          const normName = c.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
          const idx = normName.indexOf(query);
          if (idx >= 0) {
            displayName = this._esc(c.name.substring(0, idx))
              + '<strong style="color:var(--primary);">' + this._esc(c.name.substring(idx, idx + query.length)) + '</strong>'
              + this._esc(c.name.substring(idx + query.length));
          }
        }
        const pFluxo = this._normalizePartnerFluxo(c.fluxo_especie);
        const fluxoColor = pFluxo === 'Muito Alto' ? '#ef4444' : (pFluxo === 'Alto' ? '#f59e0b' : (pFluxo === 'Baixo' ? '#10b981' : '#3b82f6'));
        return `<div class="ct-partner-option" data-index="${i}" data-name="${this._esc(c.name)}" 
          style="padding:0.5rem 0.8rem; font-size:0.85rem; cursor:pointer; transition:background 0.1s; border-bottom:1px solid var(--border-color); display:flex; justify-content:space-between; align-items:center; gap:0.5rem;"
          onmouseenter="this.style.background='var(--bg-hover, rgba(59,130,246,0.1))'" 
          onmouseleave="this.style.background='transparent'"
          onmousedown="calculoTrocoModule._selectPartner(this.getAttribute('data-name'))"
        ><span>${displayName}</span><span style="font-size:0.7rem; font-weight:700; padding:0.1rem 0.45rem; border-radius:999px; background:${fluxoColor}22; color:${fluxoColor}; border:1px solid ${fluxoColor}55; flex-shrink:0;">Fluxo: ${pFluxo}</span></div>`;
      }).join('');
      dropdown.style.display = 'block';
    };

    input.addEventListener('focus', () => showDropdown(input.value));
    input.addEventListener('input', () => showDropdown(input.value));

    input.addEventListener('keydown', (e) => {
      const items = dropdown.querySelectorAll('.ct-partner-option');
      if (!items.length || dropdown.style.display === 'none') return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        highlightIndex = Math.min(highlightIndex + 1, items.length - 1);
        items.forEach((el, i) => el.style.background = i === highlightIndex ? 'var(--bg-hover, rgba(59,130,246,0.15))' : 'transparent');
        items[highlightIndex].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        highlightIndex = Math.max(highlightIndex - 1, 0);
        items.forEach((el, i) => el.style.background = i === highlightIndex ? 'var(--bg-hover, rgba(59,130,246,0.15))' : 'transparent');
        items[highlightIndex].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter' && highlightIndex >= 0) {
        e.preventDefault();
        const name = items[highlightIndex].getAttribute('data-name');
        this._selectPartner(name);
      } else if (e.key === 'Escape') {
        dropdown.style.display = 'none';
      }
    });

    input.addEventListener('blur', () => {
      setTimeout(() => { dropdown.style.display = 'none'; }, 150);
    });
    input.addEventListener('change', () => {
      this.onPartnerChange(false, false);
    });
  },

  _normalizePartnerFluxo(raw) {
    const clean = String(raw || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, '');
    if (clean === 'muitoalto') return 'Muito Alto';
    if (clean === 'alto') return 'Alto';
    if (clean === 'baixo') return 'Baixo';
    return 'Médio';
  },

  _selectPartner(name, skipCalculate = false, preserveFluxo = false) {
    const input = document.getElementById('ct-partnerInput');
    const dropdown = document.getElementById('ct-partnerDropdown');
    if (input) input.value = name;
    if (dropdown) dropdown.style.display = 'none';
    this.onPartnerChange(skipCalculate, preserveFluxo);
  },

  loadPartners(autoSelectName = null) {
    app.apiRequest('/api/clients').then(res => res.json()).then(clients => {
      this._clientsList = clients;
      if (autoSelectName) {
         this._selectPartner(autoSelectName, true, false); // Auto select without calculating during load
      }
    }).catch(err => {
      console.error('Erro ao carregar parceiros', err);
    });
  },

  async onPartnerChange(skipCalculate = false, preserveFluxo = false) {
    const input = document.getElementById('ct-partnerInput');
    
    let partnerId = null;
    let matchedClient = null;
    if (input && input.value && this._clientsList) {
        matchedClient = this._clientsList.find(c => c.name.toLowerCase().trim() === input.value.toLowerCase().trim());
        if (matchedClient) partnerId = matchedClient.id;
    }

    if (this._selectedLogisticaEvent) {
      this._selectedLogisticaEvent.matchedClientName = matchedClient ? matchedClient.name : null;
      this._updateLogisticaBanner();
      this._updateCreateModalProducerSuggestion();
    }

    if (matchedClient && !preserveFluxo) {
      const partnerFluxo = this._normalizePartnerFluxo(matchedClient.fluxo_especie);
      const b3El = document.getElementById('ct-b3');
      if (b3El && partnerFluxo) {
        b3El.value = partnerFluxo;
      }
      if (!skipCalculate) {
        this.calculate();
      }
    }

    if (!partnerId) {
      this._selectedPartnerAverage = null;
      document.getElementById('ct-mediaParceiroRow').style.display = 'none';
      document.getElementById('ct-partnerAlert').style.display = 'none';
      if (!skipCalculate) this.calculate();
      return;
    }
    
    document.getElementById('ct-mediaParceiroRow').style.display = '';
    document.getElementById('ct-mediaParceiro').textContent = 'Carregando...';
    document.getElementById('ct-partnerAlert').style.display = 'none';

    try {
        const res = await app.apiRequest('/api/assemblies?client_id=' + partnerId);
        const assemblies = await res.json();
        
        const totalValue = assemblies.reduce((sum, a) => sum + (parseFloat(a.total_value) || 0), 0);
        let totalBlocos = 0;
        assemblies.forEach(a => {
            if (a.event_parameters) {
                try {
                    const params = typeof a.event_parameters === 'string' ? JSON.parse(a.event_parameters) : a.event_parameters;
                    totalBlocos += (params.estacionamento || 0) + (params.caixas_duo || 0) + (params.caixas_kilo || 0) + (params.bilheteria || 0);
                } catch(e) {}
            }
        });
        
        this._selectedPartnerAverage = totalBlocos > 0 ? (totalValue / totalBlocos) : 0;
        
        if (!skipCalculate) {
            this.calculate();
        } else {
            // Apenas atualiza a UI da média sem forçar o recálculo (útil no clone)
            document.getElementById('ct-mediaParceiro').textContent = this._selectedPartnerAverage.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
        }
    } catch (err) {
        console.error('Erro ao buscar médias do parceiro', err);
        this._selectedPartnerAverage = null;
        document.getElementById('ct-mediaParceiroRow').style.display = 'none';
        if (!skipCalculate) this.calculate();
    }
  },

  reloadClientsDropdown(selectedId = null) {
    app.apiRequest('/api/clients').then(res => res.json()).then(clients => {
      this._clientsList = clients; // Atualiza a lista global para o autocomplete da tela principal
      const select = document.getElementById('ct-modalClientSelect');
      if (select) {
        // preserve current value if selectedId is not provided
        const currentVal = selectedId !== null ? selectedId : select.value;
        select.innerHTML = '<option value="">Nenhum (Avulso)</option>';
        clients.forEach(c => {
          const opt = document.createElement('option');
          opt.value = c.id;
          opt.textContent = c.name;
          select.appendChild(opt);
        });
        if (currentVal !== null && currentVal !== undefined) {
            select.value = currentVal;
        }
      }

      // Auto-seleciona na tela principal se acabamos de criar ou editar um parceiro
      if (selectedId) {
          const c = clients.find(x => String(x.id) === String(selectedId));
          if (c) {
              this._selectPartner(c.name, false, false);
              this._refreshCreateModalResumoIfOpen();
          }
      }
      this._updateCreateModalProducerSuggestion();
    }).catch(err => {
      console.error('Erro ao carregar clientes:', err);
      const select = document.getElementById('ct-modalClientSelect');
      if (select) select.innerHTML = '<option value="">Erro ao carregar</option>';
    });
  },

  _refreshCreateModalResumoIfOpen() {
    const modal = document.getElementById('ct-criarModal');
    const resumoEl = document.getElementById('ct-modalResumo');
    if (!modal || modal.style.display === 'none' || !resumoEl) return;
    const totalTroco = this._lastTotalTroco || 0;
    const results = this._lastResults || {};
    const formatR = (val) => val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const resumoLines = [];
    for (const key in results) {
      const r = results[key];
      const qtd = Math.round(r.qtd || 0);
      const blocos = Math.round(r.minR || 0);
      if (qtd > 0) {
        resumoLines.push(`${r.label}: ${blocos} blocos → ${formatR(qtd)}`);
      }
    }
    resumoEl.textContent = resumoLines.length > 0
      ? `Previsão de troco para o evento:\n${resumoLines.join('\n')}\nTotal: ${formatR(totalTroco)}`
      : `Total de troco: ${formatR(totalTroco)}`;
  },

  onModalClientSelectChange(clientId) {
    if (!clientId) {
      const pInput = document.getElementById('ct-partnerInput');
      if (pInput) pInput.value = '';
      this.onPartnerChange(false, false);
      this._refreshCreateModalResumoIfOpen();
      return;
    }
    const c = (this._clientsList || []).find(x => String(x.id) === String(clientId));
    if (c) {
      this._selectPartner(c.name, false, false);
      this._refreshCreateModalResumoIfOpen();
    }
  },

  handleCheckboxChange(field, val, checked) {
    const inputId = field === 'b8' ? 'ct-b8' : 'ct-b9';
    const className = field === 'b8' ? 'ct-chk-b8' : 'ct-chk-b9';
    
    const input = document.getElementById(inputId);
    if (input) {
      input.value = checked ? val : 0;
    }
    
    if (checked) {
      document.querySelectorAll(`.${className}`).forEach(c => {
        if (parseFloat(c.value) !== val) {
          c.checked = false;
        }
      });
    }
    
    this.calculate();
  },

  getNum(id) {
    const val = document.getElementById(id).value;
    return val === '' ? 0 : parseFloat(val) || 0;
  },

  getStr(id) {
    return document.getElementById(id).value;
  },

  // Pré-indexa fluxoData em Map para lookup O(1)
  _buildFluxoIndex() {
    this._fluxoIndex = new Map();
    this._fluxoMeta = { maxValidVal: 0, maxValidResults: {}, steps: {} };
    if (!window.fluxoData) return;
    
    const lastValid = {}; // colIndex -> lastRes
    
    for (const row of window.fluxoData) {
      const key = parseFloat(row[0]);
      if (isNaN(key)) continue;
      this._fluxoIndex.set(key, row);
      
      // Pré-calcular metadados para extrapolação
      if (key <= 80) {
        for (let col = 1; col < row.length; col++) {
          const res = parseFloat(row[col]);
          if (row[col] !== null && !isNaN(res)) {
            if (!this._fluxoMeta.maxValidResults[col] || key > this._fluxoMeta.maxValidResults[col].val) {
              this._fluxoMeta.maxValidVal = Math.max(this._fluxoMeta.maxValidVal, key);
            }
            this._fluxoMeta.maxValidResults[col] = { val: key, res: res };
            
            if (lastValid[col] !== undefined && res !== lastValid[col]) {
              const diff = Math.abs(res - lastValid[col]);
              if (!this._fluxoMeta.steps[col] || diff < this._fluxoMeta.steps[col]) {
                this._fluxoMeta.steps[col] = diff;
              }
            }
            lastValid[col] = res;
          }
        }
      }
    }
  },

  vlookup(val, colIndex) {
    if (!this._fluxoIndex || this._fluxoIndex.size === 0 || this._lastFluxoData !== window.fluxoData) {
      if (window.fluxoData) {
        this._buildFluxoIndex();
        this._lastFluxoData = window.fluxoData;
      }
      if (!this._fluxoIndex || this._fluxoIndex.size === 0) return 0;
    }
    
    // O(1) lookup direto
    const row = this._fluxoIndex.get(val);
    if (row) {
      const rawRes = row[colIndex - 1];
      const res = parseFloat(rawRes);
      if (rawRes !== null && !isNaN(res)) return res;
    }
    
    // Extrapolação para valores acima do máximo
    const meta = this._fluxoMeta.maxValidResults[colIndex - 1];
    if (meta && val > meta.val && meta.val > 0) {
      let extrapolated = (meta.res / meta.val) * val;
      const step = this._fluxoMeta.steps[colIndex - 1];
      if (step > 0) {
        extrapolated = Math.round(extrapolated / step) * step;
      }
      return extrapolated;
    }

    return 0;
  },

  calculate() {
    let b3Raw = this.getStr('ct-b3') || '';

    // Clear overrides if inputs change
    const b4Raw = this.getNum('ct-b4');
    const b5Raw = this.getNum('ct-b5');
    const b6Raw = this.getNum('ct-b6');
    const b7Raw = this.getNum('ct-b7');
    const b8Raw = this.getNum('ct-b8');
    const b9Raw = this.getNum('ct-b9');
    const currentInputs = JSON.stringify([b3Raw, b4Raw, b5Raw, b6Raw, b7Raw, b8Raw, b9Raw]);
    if (this._lastInputs !== currentInputs) {
      this._manualOverrides = {};
      this._lastInputs = currentInputs;
    }
    
    if (!b3Raw.trim()) {
      const tbody = document.getElementById('ct-resultsBody');
      if (tbody) tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; color: #ef4444; font-weight: bold; padding: 1rem;">Preencha o Fluxo Espécie para ver a simulação.</td></tr>';
      document.getElementById('ct-totalTroco').textContent = 'R$ 0,00';
      document.getElementById('ct-mediaRepo').textContent = 'R$ 0,00';
      document.getElementById('ct-mediaCaixa').textContent = 'R$ 0,00';
      const pa = document.getElementById('ct-partnerAlert');
      if (pa) pa.style.display = 'none';
      this._lastTotalTroco = 0;
      this._lastResults = null;
      return;
    }

    // Normalize string: remove accents, lowercase, remove spaces
    const b3 = b3Raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, "");

    const b4 = this.getNum('ct-b4'); // Caixas (DUO)
    const b5 = this.getNum('ct-b5'); // Caixas KILO (TAB)
    const totalCaixas = b4 + b5;     // Total de caixas operacionais (DUO + TAB têm mesma proporção de notas/moedas, exceto Moedas Miúdas)
    const b6 = this.getNum('ct-b6'); // Bilheteria
    const b7 = this.getNum('ct-b7'); // Estacionamento
    const b8 = this.getNum('ct-b8');
    const b9 = this.getNum('ct-b9');
    const b10 = this.getNum('ct-b10');
    
    const cards = [
      this.getNum('ct-b11'),
      this.getNum('ct-b12'),
      this.getNum('ct-b13'),
      this.getNum('ct-b14'),
      this.getNum('ct-b16'),
      this.getNum('ct-b17')
    ];
    const b15 = this.getStr('ct-b15');

    const K = this.vars;
    const isMuitoAlto = (b3 === K.K15);
    const isAltoBase = (b3 === K.K11 || isMuitoAlto);

    let isMaisDias = document.getElementById('ct-chkMaisDias') && document.getElementById('ct-chkMaisDias').checked;
    let factorMaisDias = (b3 === K.K12 && isMaisDias) ? 0.57 : 1;

    let results = {
      moedasMiudas: { label: 'Moedas Miudas', minR: 0, idealR: 0, qtd: 0, arred: 0 },
      moeda050: { label: 'Moeda - R$ 0,50', minR: 0, idealR: 0, qtd: 0, arred: 0 },
      moeda100: { label: 'Moeda - R$ 1,00', minR: 0, idealR: 0, qtd: 0, arred: 0 },
      nota2:    { label: 'Nota 2', minR: 0, idealR: 0, qtd: 0, arred: 0 },
      nota5:    { label: 'Nota 5', minR: 0, idealR: 0, qtd: 0, arred: 0 },
      nota10:   { label: 'Nota 10', minR: 0, idealR: 0, qtd: 0, arred: 0 },
      nota20:   { label: 'Nota 20', minR: 0, idealR: 0, qtd: 0, arred: 0 },
      bloco:    { label: 'Bloquinho', minR: 0, idealR: 0, qtd: 0, arred: 0 }
    };

    // Helper counts
    const countCards = (val) => cards.filter(c => c === val).length;
    const hasCard = (val) => cards.some(c => c === val);

    // --- Row 3: Moedas Miudas (based on B5 = Caixas KILO) ---
    let exprA = 0;
    if (b5 > 0) {
      if (b3 === K.K12) exprA = this.vlookup(b5, 12) / 4;
      else if (isAltoBase) exprA = this.vlookup(b5, 24) / 4;
      else if (b3 === K.K13 && b10 === 1) exprA = this.vlookup(b5, 36) / 4;
      else if (b3 === K.K14 && b10 === 1) exprA = this.vlookup(b5, 36) / 2;
    }
    let exprB = 0;
    if (hasCard(0.1)) {
      const v = this.vlookup(Math.floor(b5/4) === 0 ? 1 : Math.floor(b5/2), 24);
      exprB = countCards(0.5) * v; // Using 0.5 because Excel literally uses COUNTIF(..., 0.5)
    }
    
    let i3 = 0;
    const exprTotal = exprA + exprB;
    if (Math.floor(exprTotal / 10) * 10 === exprTotal) {
      i3 = exprTotal;
    } else {
      i3 = 10 * Math.floor(b5 / 2);
    }
    if (b5 === 1) {
      i3 += 10;
    }
    if (isMuitoAlto) {
      i3 = this._scaleMuitoAlto(i3, 10);
    }
    
    i3 *= factorMaisDias;
    
    results.moedasMiudas.qtd = i3;
    results.moedasMiudas.idealR = totalCaixas === 0 ? 0 : i3 / totalCaixas;
    results.moedasMiudas.arred = i3 === 0 ? 0 : (Math.floor(i3*0.6/i3) ? i3*0.6 : Math.ceil(i3*0.6/50)*50);

    // --- Row 4: Moeda 0.50 (mesma proporção para Caixas DUO + TAB) ---
    let i4 = 0;
    if (b3 === K.K12) i4 = b10 === 0.5 ? this.vlookup(totalCaixas, 12)/2 : 0;
    else if (isAltoBase) i4 = b10 === 0.5 ? this.vlookup(totalCaixas, 24)/2 : 0;
    else if (b3 === K.K13) i4 = b10 === 0.5 ? this.vlookup(totalCaixas, 36)/2 : 0;
    else if (b3 === K.K14) i4 = b10 === 0.5 ? this.vlookup(totalCaixas, 36)/2 : 0;
    
    if (totalCaixas > 0 && hasCard(0.5)) {
      const v = this.vlookup(Math.floor(totalCaixas/2) === 0 ? 1 : Math.floor(totalCaixas/2), 24);
      i4 += countCards(0.5) * v;
    }
    if (isMuitoAlto) {
      i4 = this._scaleMuitoAlto(i4, 50);
    }
    i4 *= factorMaisDias;
    results.moeda050.qtd = i4;
    results.moeda050.idealR = totalCaixas === 0 ? 0 : i4 / totalCaixas;
    results.moeda050.arred = i4 === 0 ? 0 : (Math.floor(i4*0.6/i4) ? i4*0.6 : Math.ceil(i4*0.6/50)*50);

    // --- Row 5: Moeda 1.00 (mesma proporção para Caixas DUO + TAB) ---
    let i5 = 0;
    if (b3 === K.K12) i5 = (b10 === 1 ? this.vlookup(totalCaixas, 12) : 0) + (b10 === 0.5 ? this.vlookup(totalCaixas, 12)/2 : 0);
    else if (isAltoBase) i5 = (b10 === 1 ? this.vlookup(totalCaixas, 24) : 0) + (b10 === 0.5 ? this.vlookup(totalCaixas, 24)/2 : 0);
    else if (b3 === K.K13) i5 = (b10 === 1 ? this.vlookup(totalCaixas, 36) : 0) + (b10 === 0.5 ? this.vlookup(totalCaixas, 36)/2 : 0);
    else if (b3 === K.K14) i5 = (b10 === 1 ? this.vlookup(totalCaixas, 48) : 0) + (b10 === 0.5 ? this.vlookup(totalCaixas, 48)/2 : 0);

    if (totalCaixas > 0 && hasCard(1)) i5 += countCards(1) * this.vlookup(Math.floor(totalCaixas/2)===0?1:Math.floor(totalCaixas/2), 24);
    if (totalCaixas > 0 && b15 === 'Sim') i5 += this.vlookup(Math.floor(totalCaixas/3)===0?1:Math.floor(totalCaixas/3), 24);
    if (isMuitoAlto) {
      i5 = this._scaleMuitoAlto(i5, 50);
    }
    
    i5 *= factorMaisDias;
    results.moeda100.qtd = i5;
    results.moeda100.idealR = totalCaixas === 0 ? 0 : i5 / totalCaixas;
    results.moeda100.arred = i5 === 0 ? 0 : (Math.floor(i5*0.6/i5) ? i5*0.6 : Math.ceil(i5*0.6/50)*50);

    // --- Row 6: Nota 2 (mesma proporção para Caixas DUO + TAB) ---
    let i6 = 0;
    if (b3 === K.K12) i6 = (totalCaixas > 0 && hasCard(2)) ? this.vlookup(totalCaixas, 3) + countCards(2)*this.vlookup(Math.floor(totalCaixas/2)===0?1:Math.floor(totalCaixas/2), 3) : this.vlookup(totalCaixas, 3);
    else if (isAltoBase) i6 = (totalCaixas > 0 && hasCard(2)) ? this.vlookup(totalCaixas, 15) + countCards(2)*this.vlookup(Math.floor(totalCaixas/2)===0?1:Math.floor(totalCaixas/2), 15) : this.vlookup(totalCaixas, 15);
    else if (b3 === K.K13) i6 = (totalCaixas > 0 && hasCard(2)) ? this.vlookup(totalCaixas, 27) + countCards(2)*this.vlookup(Math.floor(totalCaixas/2)===0?1:Math.floor(totalCaixas/2), 27) : this.vlookup(totalCaixas, 27);
    else if (b3 === K.K14) i6 = (totalCaixas > 0 && hasCard(2)) ? this.vlookup(totalCaixas, 39) + countCards(2)*this.vlookup(Math.floor(totalCaixas/2)===0?1:Math.floor(totalCaixas/2), 39) : this.vlookup(totalCaixas, 39);

    if (totalCaixas > 0 && b15 === 'Sim') i6 += this.vlookup(Math.floor(totalCaixas/3)===0?1:Math.floor(totalCaixas/3), 27);
    if (isMuitoAlto) {
      i6 = this._scaleMuitoAlto(i6, K.K6);
    }
    
    i6 *= factorMaisDias;
    results.nota2.qtd = i6;
    results.nota2.idealR = totalCaixas === 0 ? 0 : i6 / totalCaixas;
    results.nota2.arred = i6 === 0 ? 0 : (Math.floor(i6*0.6/i6) ? i6*0.6 : Math.ceil(i6*0.6/300)*300);

    // --- Row 7: Nota 5 (mesma proporção para Caixas DUO + TAB) ---
    let i7 = 0;
    if (b3 === K.K12) i7 = (totalCaixas > 0 && hasCard(5)) ? this.vlookup(totalCaixas, 6) + countCards(5)*this.vlookup(Math.floor(totalCaixas/2)===0?1:Math.floor(totalCaixas/2), 6) : this.vlookup(totalCaixas, 6);
    else if (isAltoBase) i7 = (totalCaixas > 0 && hasCard(5)) ? this.vlookup(totalCaixas, 18) + countCards(5)*this.vlookup(Math.floor(totalCaixas/2)===0?1:Math.floor(totalCaixas/2), 18) : this.vlookup(totalCaixas, 18);
    else if (b3 === K.K13) i7 = (totalCaixas > 0 && hasCard(5)) ? this.vlookup(totalCaixas, 30) + countCards(5)*this.vlookup(Math.floor(totalCaixas/2)===0?1:Math.floor(totalCaixas/2), 30) : this.vlookup(totalCaixas, 30);
    else if (b3 === K.K14) i7 = (totalCaixas > 0 && hasCard(5)) ? this.vlookup(totalCaixas, 42) + countCards(5)*this.vlookup(Math.floor(totalCaixas/2)===0?1:Math.floor(totalCaixas/2), 42) : this.vlookup(totalCaixas, 42);

    if (b3 === K.K12 || isAltoBase || b3 === K.K14) {
       if (b6 > 0 && b8 > 0 && b8/2 !== Math.floor(b8/2)) i7 += K.K7 * b6;
       if (b7 > 0 && b9 > 0 && b9/2 !== Math.floor(b9/2)) i7 += K.K7 * b7;
    }
    if (totalCaixas > 0 && b15 === 'Sim') i7 += this.vlookup(Math.floor(totalCaixas/3)===0?1:Math.floor(totalCaixas/3), 30);
    if (totalCaixas === 0) i7 += K.K7 * b6;
    if (isMuitoAlto) {
      i7 = this._scaleMuitoAlto(i7, K.K7);
    }
    
    i7 *= factorMaisDias;
    results.nota5.qtd = i7;
    results.nota5.idealR = (totalCaixas === 0 ? 0 : i7 / totalCaixas) + (totalCaixas === 0 && b6 > 0 ? i7 / b6 : 0);
    results.nota5.arred = i7 === 0 ? 0 : (Math.floor(i7*0.6/i7) ? i7*0.6 : Math.ceil(i7*0.6/300)*300);

    // --- Row 8: Nota 10 (mesma proporção para Caixas DUO + TAB) ---
    let i8 = 0;
    if (b3 === K.K12) i8 = (totalCaixas > 0 && hasCard(10)) ? this.vlookup(totalCaixas, 9) + countCards(10)*this.vlookup(Math.floor(totalCaixas/2)===0?1:Math.floor(totalCaixas/2), 9) : this.vlookup(totalCaixas, 9);
    else if (isAltoBase) i8 = (totalCaixas > 0 && hasCard(10)) ? this.vlookup(totalCaixas, 21) + countCards(10)*this.vlookup(Math.floor(totalCaixas/2)===0?1:Math.floor(totalCaixas/2), 21) : this.vlookup(totalCaixas, 21);
    else if (b3 === K.K13) i8 = (totalCaixas > 0 && hasCard(10)) ? this.vlookup(totalCaixas, 33) + countCards(10)*this.vlookup(Math.floor(totalCaixas/2)===0?1:Math.floor(totalCaixas/2), 33) : this.vlookup(totalCaixas, 33);
    else if (b3 === K.K14) i8 = (totalCaixas > 0 && hasCard(10)) ? this.vlookup(totalCaixas, 45) + countCards(10)*this.vlookup(Math.floor(totalCaixas/2)===0?1:Math.floor(totalCaixas/2), 45) : this.vlookup(totalCaixas, 45);

    if (b3 === K.K12 || isAltoBase || b3 === K.K14) {
       if (b6 > 0 && b8 > 0 && b8/2 === Math.floor(b8/2)) i8 += K.K8 * b6;
       if (b7 > 0 && b9 > 0 && b9/2 === Math.floor(b9/2)) i8 += K.K8 * b7;
    }
    if (totalCaixas > 0 && b15 === 'Sim') i8 += this.vlookup(Math.floor(totalCaixas/3)===0?1:Math.floor(totalCaixas/3), 33);
    if (totalCaixas === 0) i8 += K.K7 * b7;
    if (isMuitoAlto) {
      i8 = this._scaleMuitoAlto(i8, K.K8);
    }
    
    i8 *= factorMaisDias;
    results.nota10.qtd = i8;
    results.nota10.idealR = (totalCaixas === 0 ? 0 : i8 / totalCaixas) + (totalCaixas === 0 && b6 > 0 ? i8 / b6 : 0);
    results.nota10.arred = i8 === 0 ? 0 : (Math.floor(i8*0.6/i8) ? i8*0.6 : Math.ceil(i8*0.6/300)*300);

    // --- Row 9: Nota 20 ---
    let i9 = 0;
    if (b3 === K.K12 || true) {
      if (b6 > 0 && totalCaixas < 1) i9 += b6 * K.K9;
    }
    if (hasCard(20)) {
      i9 += 100 * (b7 + b6) * countCards(20);
    }
    
    i9 *= factorMaisDias;
    results.nota20.qtd = i9;
    results.nota20.idealR = (totalCaixas === 0 ? 0 : i9 / totalCaixas) + (totalCaixas === 0 && b6 > 0 ? i9 / b6 : 0);
    results.nota20.arred = i9 === 0 ? 0 : Math.ceil(i9*0.6/100)*100;

    // --- Row 10: Bloquinho ---
    let i10 = 0;
    if (b3 === K.K12 || true) {
      i10 = totalCaixas * K.K10;
    }
    
    i10 *= factorMaisDias;
    results.bloco.qtd = i10;
    results.bloco.idealR = totalCaixas === 0 ? 0 : i10 / totalCaixas;
    results.bloco.arred = i10 === 0 ? 0 : (Math.floor(i10*0.6/i10) ? i10*0.6 : Math.ceil(i10*0.6/250)*250);

    // Mins (H column equivalents * something)
    // Mins (H column equivalents * something)
    // Se isMaisDias for true e gerou algum valor, garante no mínimo 1 bloco se a regra geral era gerar algo.
    results.moedasMiudas.minR = (factorMaisDias < 1 && results.moedasMiudas.qtd > 0) ? Math.max(1, results.moedasMiudas.qtd / 10) : results.moedasMiudas.qtd / 10;
    results.moeda050.minR = (factorMaisDias < 1 && results.moeda050.qtd > 0) ? Math.max(1, results.moeda050.qtd / 50) : results.moeda050.qtd / 50;
    results.moeda100.minR = (factorMaisDias < 1 && results.moeda100.qtd > 0) ? Math.max(1, results.moeda100.qtd / 50) : results.moeda100.qtd / 50;
    results.nota2.minR = (factorMaisDias < 1 && results.nota2.qtd > 0) ? Math.max(1, results.nota2.qtd / K.K6) : results.nota2.qtd / K.K6;
    results.nota5.minR = (factorMaisDias < 1 && results.nota5.qtd > 0) ? Math.max(1, results.nota5.qtd / K.K7) : results.nota5.qtd / K.K7;
    results.nota10.minR = (factorMaisDias < 1 && results.nota10.qtd > 0) ? Math.max(1, results.nota10.qtd / K.K8) : results.nota10.qtd / K.K8;
    results.nota20.minR = (factorMaisDias < 1 && results.nota20.qtd > 0) ? Math.max(1, results.nota20.qtd / K.K9) : results.nota20.qtd / K.K9;
    results.bloco.minR = (factorMaisDias < 1 && results.bloco.qtd > 0) ? Math.max(1, results.bloco.qtd / K.K10) : results.bloco.qtd / K.K10;

    // Apply manual overrides (1 bloco de moedas_miudas = R$ 10,00; 1 bloco de moedas 0,50/1,00 = R$ 50,00)
    const factors = {
      moedasMiudas: 10,
      moeda050: 50,
      moeda100: 50,
      nota2: K.K6,
      nota5: K.K7,
      nota10: K.K8,
      nota20: K.K9,
      bloco: K.K10
    };

    if (factorMaisDias < 1) {
      for (const k of Object.keys(results)) {
         results[k].minR = Math.round(results[k].minR);
         results[k].qtd = results[k].minR * factors[k];
      }
    }

    if (this._manualOverrides) {
      for (const k of Object.keys(results)) {
        if (this._manualOverrides[k] !== undefined) {
          results[k].minR = this._manualOverrides[k];
          results[k].qtd = results[k].minR * factors[k];
        }
      }
    }

    this.renderResults(results);
  },

  renderResults(results) {
    const tbody = document.getElementById('ct-resultsBody');
    if (!tbody) return;

    const b4 = this.getNum('ct-b4');
    const b5 = this.getNum('ct-b5');
    const totalCaixas = b4 + b5;
    const b6 = this.getNum('ct-b6');

    let html = '';
    let totTroco = 0;
    let mediaRepoSum = 0; // SUM(M4:M9) = all except Bloquinho
    let mediaCaixaSum = 0; // SUM(M4:M10) = all including Bloquinho

    const formatR = (val) => val === 0 ? '-' : val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

    const keys = Object.keys(results);
    for (const key of keys) {
      const r = results[key];
      const emBlocos = Math.round(r.minR || 0);
      const valorTroco = Math.round(r.qtd || 0);
      totTroco += valorTroco;
      
      // Média Cx = I / (Caixas DUO + Caixas TAB) (para notas 5,10,20 sem caixas, usa Bilheteria)
      let mediaCx = 0;
      if (totalCaixas > 0) {
        mediaCx = valorTroco / totalCaixas;
      }
      if (totalCaixas === 0 && b6 > 0 && (key === 'nota5' || key === 'nota10' || key === 'nota20')) {
        mediaCx = valorTroco / b6;
      }

      // Média Reposição = sum of mediaCx for everything EXCEPT bloquinho
      if (key !== 'bloco' && key !== 'moeda050') {
        mediaRepoSum += mediaCx;
      }
      // Média Caixa = sum of mediaCx for everything EXCEPT moeda 0.50
      if (key !== 'moeda050') {
        mediaCaixaSum += mediaCx;
      }
      
      html += `
        <tr>
          <td style="padding: 0.4rem 0.6rem; border-bottom: 1px solid var(--border-color); font-weight: 500; font-size: 0.85rem;">${r.label}</td>
          <td style="text-align: center; padding: 0.2rem 0.4rem; border-bottom: 1px solid var(--border-color); background: rgba(0,0,0,0.05);">
            <input type="number" min="0" step="1" 
                   style="width: 50px; text-align: center; border: 1px solid var(--border-color); border-radius: 4px; padding: 0.2rem; font-weight: bold; font-size: 0.85rem; ${(this._manualOverrides && this._manualOverrides[key] !== undefined) ? 'background: #fef08a; color: #854d0e; border-color: #eab308;' : 'background: var(--bg-card); color: var(--text-color);'}" 
                   value="${emBlocos}" 
                   onchange="calculoTrocoModule.handleOverride('${key}', this.value)"
                   title="Quantidade de blocos necessária. Pode ser editado.">
          </td>
          <td style="text-align: right; padding: 0.4rem 0.6rem; border-bottom: 1px solid var(--border-color); font-size: 0.85rem;">${formatR(valorTroco)}</td>
          <td style="text-align: right; padding: 0.4rem 0.6rem; border-bottom: 1px solid var(--border-color); font-size: 0.85rem; color: #4472c4;">${mediaCx ? formatR(mediaCx) : '-'}</td>
        </tr>
      `;
    }

    tbody.innerHTML = html;
    document.getElementById('ct-totalTroco').textContent = formatR(totTroco);
    document.getElementById('ct-mediaRepo').textContent = formatR(mediaRepoSum);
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

    // Store last results and totTroco for creating montagem
    this._lastTotalTroco = totTroco;
    this._lastResults = results;
  },

  async openCreateModal() {
    const modal = document.getElementById('ct-criarModal');
    if (!modal) return;
    
    // Explicitly reset the client select immediately so it doesn't show a cached value while loading
    const select = document.getElementById('ct-modalClientSelect');
    if (select) {
        select.value = '';
    }

    const fluxoEspecie = document.getElementById('ct-b3').value.trim();
    if (!fluxoEspecie) {
      alert('O Fluxo Espécie é obrigatório. Por favor, preencha-o antes de continuar.');
      return;
    }

    const totalTroco = this._lastTotalTroco || 0;
    if (totalTroco <= 0) {
      alert('Preencha os parâmetros primeiro para gerar valores de troco.');
      return;
    }
    const prefilledName = this._selectedLogisticaEvent?.eventName || '';
    document.getElementById('ct-modalEventName').value = prefilledName;
    
    let targetDate = new Date();
    const prefilledIso = this._selectedLogisticaEvent?.eventDate || '';
    const isoParts = prefilledIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (document.getElementById('ct-modalEventDay')) {
        if (isoParts) {
            const py = parseInt(isoParts[1], 10);
            const pm = parseInt(isoParts[2], 10);
            const pd = parseInt(isoParts[3], 10);
            targetDate = new Date(py, pm - 1, pd);
            document.getElementById('ct-modalEventDay').value = String(pd).padStart(2, '0');
            document.getElementById('ct-modalEventMonth').value = String(pm).padStart(2, '0');
            document.getElementById('ct-modalEventYear').value = py;
        } else {
            document.getElementById('ct-modalEventDay').value = '';
            document.getElementById('ct-modalEventMonth').value = String(targetDate.getMonth() + 1).padStart(2, '0');
            document.getElementById('ct-modalEventYear').value = targetDate.getFullYear();
        }
    }
    
    // Clear and render manager selector with available managers (pré-selecionando todos os gerentes vindos da Logística)
    const logisticaMatched = Array.isArray(this._selectedLogisticaEvent?.matchedManagers)
        ? this._selectedLogisticaEvent.matchedManagers
        : [];
    const prefilledIds = Array.isArray(this._selectedLogisticaEvent?.matchedManagerIds)
        ? this._selectedLogisticaEvent.matchedManagerIds.map(id => id)
        : logisticaMatched.map(m => m.id);

    const hasMissingInGlobal = prefilledIds.some(id => !(window._activeManagers || []).some(m => String(m.id) === String(id)));
    if (((!window._activeManagers || !window._activeManagers.length) || hasMissingInGlobal) && typeof blacklist !== 'undefined' && typeof blacklist.loadManagers === 'function') {
        await blacklist.loadManagers();
    }
    // Garantir que todos os gerentes vindos da API constem na lista local mesmo se o navegador tinha cache anterior
    if (logisticaMatched.length > 0) {
        if (!Array.isArray(window._activeManagers)) window._activeManagers = [];
        logisticaMatched.forEach(m => {
            if (m && m.id !== undefined && !window._activeManagers.some(x => String(x.id) === String(m.id))) {
                window._activeManagers.push({ id: m.id, name: m.name, status: 'active' });
            }
        });
    }

    this._selectedManagerIds = [...prefilledIds];
    if (typeof utils !== 'undefined' && typeof utils.renderManagerSelector === 'function') {
        const availableManagers = await this._getAvailableManagers(targetDate, this._selectedManagerIds);
        utils.renderManagerSelector('ct-modalManagerSelect', this._selectedManagerIds, (ids) => {
            this._selectedManagerIds = ids;
        }, availableManagers);
    }
    
    document.getElementById('ct-modalError').style.display = 'none';
    const formatR = (val) => val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

    // Build preview of per-type breakdown
    const results = this._lastResults || {};
    let resumoLines = [];
    for (const key in results) {
      const r = results[key];
      const qtd = Math.round(r.qtd || 0);
      const blocos = Math.round(r.minR || 0);
      if (qtd > 0) {
        resumoLines.push(`${r.label}: ${blocos} blocos → ${formatR(qtd)}`);
      }
    }
    const resumo = resumoLines.length > 0
      ? `Previsão de troco para o evento:\n${resumoLines.join('\n')}\nTotal: ${formatR(totalTroco)}`
      : `Total de troco: ${formatR(totalTroco)}`;
    
    document.getElementById('ct-modalResumo').textContent = resumo;
    document.getElementById('ct-modalResumo').style.whiteSpace = 'pre-line';
    modal.style.display = 'flex';
    
    const partnerInput = document.getElementById('ct-partnerInput');
    let selectedPartner = '';
    if (partnerInput && partnerInput.value && this._clientsList) {
        const client = this._clientsList.find(c => c.name.toLowerCase().trim() === partnerInput.value.toLowerCase().trim());
        if (client) selectedPartner = client.id;
    }
    this.reloadClientsDropdown(selectedPartner);
    this._updateCreateModalProducerSuggestion();

    setTimeout(() => document.getElementById('ct-modalEventName').focus(), 100);
  },

  async _getAvailableManagers(targetDateObj, keepSelectedIds = []) {
      const managers = window._activeManagers || [];
      if (!managers.length) return [];
      const keepSet = new Set((keepSelectedIds || []).map(id => String(id)));
      
      const getYYYYMMDD = (d) => {
          if (!d || isNaN(d.getTime())) return null;
          return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
      };
      const targetDateStr = getYYYYMMDD(targetDateObj);
      
      const frequencies = {};
      managers.forEach(m => frequencies[m.id] = 0);
      const busyManagerIds = new Set();
      
      try {
          // Fetch simple assemblies to check manager availability
          const res = await app.apiRequest('/api/assemblies?simple=true');
          if (res.ok) {
              const assemblies = await res.json();
              assemblies.forEach(a => {
                  let assemblyManagers = [];
                  if (a.event_parameters) {
                      try {
                          const ep = typeof a.event_parameters === 'string' ? JSON.parse(a.event_parameters) : a.event_parameters;
                          if (ep.manager_ids) assemblyManagers = ep.manager_ids;
                      } catch(e) {}
                  }
                  
                  assemblyManagers.forEach(mId => {
                      if (frequencies[mId] !== undefined) frequencies[mId]++;
                  });
                  
                  if (targetDateStr) {
                      let aDateObj;
                      try {
                          if (a.event_parameters) {
                              const ep = typeof a.event_parameters === 'string' ? JSON.parse(a.event_parameters) : a.event_parameters;
                              if (ep.event_date) {
                                  const parts = ep.event_date.split('-');
                                  if (parts.length === 3) aDateObj = new Date(parseInt(parts[0]), parseInt(parts[1])-1, parseInt(parts[2]));
                              }
                          }
                      } catch(e) {}
                      if (!aDateObj) aDateObj = new Date(a.created_at || 0);
                      
                      if (getYYYYMMDD(aDateObj) === targetDateStr) {
                          assemblyManagers.forEach(mId => busyManagerIds.add(String(mId)));
                      }
                  }
              });
          }
      } catch(e) {
          console.error("Erro ao buscar montagens para checar disponibilidade:", e);
      }
      
      const available = managers.filter(m => !busyManagerIds.has(String(m.id)) || keepSet.has(String(m.id)));
      
      available.sort((a, b) => {
          const freqA = frequencies[a.id] || 0;
          const freqB = frequencies[b.id] || 0;
          if (freqB !== freqA) return freqB - freqA;
          return a.name.localeCompare(b.name);
      });
      
      return available;
  },

  async _refreshManagerSelector() {
      if (typeof utils === 'undefined' || typeof utils.renderManagerSelector !== 'function') return;
      
      let targetDate = new Date();
      const dStr = document.getElementById('ct-modalEventDay')?.value;
      const mStr = document.getElementById('ct-modalEventMonth')?.value;
      const yStr = document.getElementById('ct-modalEventYear')?.value;
      
      if (dStr && mStr && yStr) {
          targetDate = new Date(parseInt(yStr), parseInt(mStr)-1, parseInt(dStr));
      }
      
      const availableManagers = await this._getAvailableManagers(targetDate);
      const availableIdSet = new Set(availableManagers.map(m => String(m.id)));
      this._selectedManagerIds = (this._selectedManagerIds || []).filter(id => availableIdSet.has(String(id)));
      utils.renderManagerSelector('ct-modalManagerSelect', this._selectedManagerIds, (ids) => {
          this._selectedManagerIds = ids;
      }, availableManagers);
  },

  closeCreateModal() {
    const modal = document.getElementById('ct-criarModal');
    if (modal) modal.style.display = 'none';
  },

  onTabOpen() {
    // Ao entrar na aba de criar troco, abre o modal com os eventos previstos da semana caso nenhum cálculo esteja em andamento
    if (!this._selectedLogisticaEvent && (!this._lastTotalTroco || this._lastTotalTroco <= 0)) {
      this.openLogisticaModal();
    }
  },

  _isLogisticaTrocoPendente(ev) {
    if (!ev) return false;
    if (typeof ev.isTrocoPendente === 'boolean') return ev.isTrocoPendente;
    return (Number(ev.trocoQty) || 0) > 0 && !ev.isTrocoOk;
  },

  openLogisticaModal() {
    const modal = document.getElementById('ct-logisticaModal');
    if (!modal) return;
    this._pendingLogisticaMap = new Map();
    if (Array.isArray(this._selectedLogisticaEvents)) {
      this._selectedLogisticaEvents.forEach(ev => {
        if (ev && ev.id && !ev.alreadyCreated && this._isLogisticaTrocoPendente(ev)) {
          this._pendingLogisticaMap.set(String(ev.id), ev);
        }
      });
    }
    modal.style.display = 'flex';
    const searchInput = document.getElementById('ct-logisticaSearchInput');
    if (searchInput) searchInput.value = '';
    const cycleSelect = document.getElementById('ct-logisticaCycleSelect');
    if (cycleSelect) cycleSelect.value = this._logisticaCycle || 'wed_tue';
    this._updateLogisticaModalFooter();
    const shouldForceRefresh = !!this._logisticaNeedsRefresh;
    this._logisticaNeedsRefresh = false;
    this.loadLogisticaEvents(shouldForceRefresh);
  },

  closeLogisticaModal() {
    const modal = document.getElementById('ct-logisticaModal');
    if (modal) modal.style.display = 'none';
  },

  navigateLogisticaWeek(delta, resetToZero = false) {
    if (resetToZero) {
      this._logisticaOffset = 0;
    } else {
      this._logisticaOffset = (this._logisticaOffset || 0) + delta;
    }
    this.loadLogisticaEvents(false);
  },

  changeLogisticaCycle(cycle) {
    this._logisticaCycle = cycle === 'mon_sun' ? 'mon_sun' : 'wed_tue';
    this._logisticaOffset = 0;
    this.loadLogisticaEvents(false);
  },

  async loadLogisticaEvents(forceRefresh = false) {
    const listEl = document.getElementById('ct-logisticaListContainer');
    const rangeEl = document.getElementById('ct-logisticaRangeLabel');
    const todayBtn = document.getElementById('ct-logisticaTodayBtn');
    if (todayBtn) {
      todayBtn.style.opacity = this._logisticaOffset === 0 ? '1' : '0.8';
      todayBtn.textContent = this._logisticaOffset === 0 ? 'Semana Atual' : 'Voltar p/ Atual';
    }
    if (listEl) {
      listEl.innerHTML = '<div style="padding: 2rem; text-align: center; color: var(--text-secondary); font-size: 0.9rem;">⏳ Carregando eventos previstos da semana na Logística...</div>';
    }

    try {
      const params = new URLSearchParams({
        cycle: this._logisticaCycle || 'wed_tue',
        offset: String(this._logisticaOffset || 0)
      });
      if (forceRefresh) params.set('refresh', 'true');

      const [res] = await Promise.all([
        app.apiRequest('/api/logistica/eventos-semana?' + params.toString()),
        (!Array.isArray(this._clientsList) || this._clientsList.length === 0)
          ? app.apiRequest('/api/clients').then(r => r.ok ? r.json() : null).then(list => { if (Array.isArray(list)) this._clientsList = list; }).catch(() => {})
          : Promise.resolve()
      ]);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Falha ao consultar sistema de Logística.');
      }

      this._logisticaEvents = Array.isArray(data.events) ? data.events : [];
      if (this._pendingLogisticaMap && this._pendingLogisticaMap.size > 0) {
        this._logisticaEvents.forEach(ev => {
          if (ev && (ev.alreadyCreated || !this._isLogisticaTrocoPendente(ev))) {
            this._pendingLogisticaMap.delete(String(ev.id));
          }
        });
        this._updateLogisticaModalFooter();
      }
      if (rangeEl) {
        rangeEl.textContent = `${data.startDateBr || ''} a ${data.endDateBr || ''} (${this._logisticaEvents.length})`;
      }
      this.renderLogisticaEventsList();
    } catch (err) {
      console.error('Erro ao buscar eventos da Logística:', err);
      if (listEl) {
        listEl.innerHTML = `
          <div style="padding: 1.5rem; text-align: center; color: #ef4444; background: rgba(239,68,68,0.08); border: 1px solid rgba(239,68,68,0.3); border-radius: 8px; font-size: 0.85rem;">
            <strong>Erro ao carregar eventos da Logística:</strong><br>${this._esc(err.message || 'Erro de conexão')}
            <div style="margin-top: 0.75rem;">
              <button type="button" onclick="calculoTrocoModule.loadLogisticaEvents(true)" style="padding: 0.35rem 0.8rem; background: #2563eb; color: #fff; border: none; border-radius: 6px; font-weight: 600; cursor: pointer;">Tentar Novamente</button>
            </div>
          </div>`;
      }
    }
  },

  renderLogisticaEventsList() {
    const listEl = document.getElementById('ct-logisticaListContainer');
    if (!listEl) return;

    const searchRaw = (document.getElementById('ct-logisticaSearchInput')?.value || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

    const items = (this._logisticaEvents || [])
      .filter(ev => {
        if (!searchRaw) return true;
        const hay = `${ev.eventName || ''} ${ev.clientName || ''} ${ev.managerName || ''} ${ev.eventDateBr || ''}`
          .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        return hay.includes(searchRaw);
      })
      .sort((a, b) => {
        const getRank = (ev) => {
          if (ev.alreadyCreated) return 2;
          if (!this._isLogisticaTrocoPendente(ev)) return 1;
          return 0;
        };
        const rDiff = getRank(a) - getRank(b);
        if (rDiff !== 0) return rDiff;
        const cmpDate = String(a.eventDate || '').localeCompare(String(b.eventDate || ''));
        if (cmpDate !== 0) return cmpDate;
        return String(a.eventName || '').localeCompare(String(b.eventName || ''));
      });

    if (items.length === 0) {
      listEl.innerHTML = `
        <div style="padding: 2rem 1rem; text-align: center; color: var(--text-secondary); border: 1px dashed var(--border-color); border-radius: 8px;">
          <div style="font-size: 0.92rem; font-weight: 600; margin-bottom: 0.35rem;">Nenhum evento encontrado neste período.</div>
          <div style="font-size: 0.8rem; margin-bottom: 0.85rem;">Use os botões abaixo para consultar a semana anterior ou próxima semana.</div>
          <div style="display: flex; justify-content: center; gap: 0.5rem; flex-wrap: wrap;">
            <button type="button" onclick="calculoTrocoModule.navigateLogisticaWeek(-1)" style="padding: 0.35rem 0.75rem; background: var(--bg-card); color: var(--text-color); border: 1px solid var(--border-color); border-radius: 6px; font-size: 0.8rem; font-weight: 600; cursor: pointer;">◀ Ver Semana Anterior</button>
            <button type="button" onclick="calculoTrocoModule.navigateLogisticaWeek(1)" style="padding: 0.35rem 0.75rem; background: var(--bg-card); color: var(--text-color); border: 1px solid var(--border-color); border-radius: 6px; font-size: 0.8rem; font-weight: 600; cursor: pointer;">Ver Próxima Semana ▶</button>
          </div>
        </div>`;
      return;
    }

    listEl.innerHTML = items.map(ev => {
      const isAlreadyCreated = !!ev.alreadyCreated;
      const isTrocoPendente = this._isLogisticaTrocoPendente(ev);
      const isNoTrocoNeeded = !isAlreadyCreated && !isTrocoPendente;
      const isLocked = isAlreadyCreated || isNoTrocoNeeded;
      const hasTroco = (ev.trocoQty || 0) > 0;
      const isChecked = !isLocked && this._pendingLogisticaMap && this._pendingLogisticaMap.has(String(ev.id));
      const anyChecked = this._pendingLogisticaMap && this._pendingLogisticaMap.size > 0;
      const b = ev.breakdown || {};
      const duoParts = [];
      if (b.caixaFixo > 0) duoParts.push(`Fixo: ${b.caixaFixo}`);
      if (b.caixaMovel > 0) duoParts.push(`Móvel: ${b.caixaMovel}`);
      if (b.gerenteDuoCaixaFixo > 0) duoParts.push(`Ger.DUO Cx: ${b.gerenteDuoCaixaFixo}`);
      const duoDetail = duoParts.length > 0 ? ` (${duoParts.join(' + ')})` : '';
      const cardBg = isLocked
        ? 'rgba(156, 163, 175, 0.06)'
        : (isChecked ? 'rgba(37, 99, 235, 0.12)' : 'var(--bg-color)');
      const cardBorder = isChecked ? '#2563eb' : 'var(--border-color)';
      const borderLeftColor = isAlreadyCreated
        ? '#ca8a04'
        : (isNoTrocoNeeded ? '#9ca3af' : (isChecked ? '#2563eb' : (hasTroco ? '#00b050' : '#9ca3af')));
      const lockTitle = isAlreadyCreated
        ? 'Troco já criado no Core — seleção bloqueada'
        : 'Sem troco pendente na Logística — este evento não precisa de troco';

      return `
        <div data-event-id="${this._esc(ev.id)}" ${isLocked ? `title="${lockTitle}"` : `onclick="calculoTrocoModule.toggleLogisticaEventSelection(this.getAttribute('data-event-id'))"`}
             style="padding: 0.7rem 0.85rem; background: ${cardBg}; border: 1px solid ${cardBorder}; border-left: 4px solid ${borderLeftColor}; border-radius: 8px; cursor: ${isLocked ? 'not-allowed' : 'pointer'}; opacity: ${isLocked ? '0.62' : '1'}; transition: background 0.15s, border-color 0.15s; display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap;">
          <div style="display: flex; align-items: flex-start; gap: 0.65rem; flex: 1; min-width: 220px;">
            <input type="checkbox" class="no-cooldown" data-event-id="${this._esc(ev.id)}" ${isLocked ? 'disabled' : (isChecked ? 'checked' : '')}
                   ${isLocked ? 'onclick="event.stopPropagation(); return false;"' : `onclick="event.stopPropagation(); calculoTrocoModule.toggleLogisticaEventSelection(this.getAttribute('data-event-id'))"`}
                   style="width: 18px; height: 18px; margin-top: 2px; cursor: ${isLocked ? 'not-allowed' : 'pointer'}; opacity: ${isLocked ? '0.35' : '1'}; accent-color: #2563eb; flex-shrink: 0;">
            <div style="flex: 1; min-width: 0;">
              <div style="display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap;">
                <span style="font-size: 0.9rem; font-weight: 700; color: var(--text-color);">${this._esc(ev.eventName)}</span>
                ${isAlreadyCreated ? '<span style="font-size: 0.68rem; font-weight: 700; padding: 0.12rem 0.45rem; border-radius: 999px; background: rgba(234,179,8,0.18); color: #ca8a04; border: 1px solid rgba(234,179,8,0.4);">✓ Já criado no Core</span>' : ''}
                ${isNoTrocoNeeded
                  ? (hasTroco && ev.isTrocoOk
                      ? '<span style="font-size: 0.68rem; font-weight: 700; padding: 0.12rem 0.5rem; border-radius: 999px; background: rgba(16,185,129,0.14); color: #059669; border: 1px solid rgba(16,185,129,0.35);">✓ Troco OK na Logística (não precisa de troco)</span>'
                      : '<span style="font-size: 0.68rem; font-weight: 700; padding: 0.12rem 0.5rem; border-radius: 999px; background: rgba(239,68,68,0.14); color: #ef4444; border: 1px solid rgba(239,68,68,0.35);">🚫 Evento não precisa de troco</span>')
                  : ''}
              </div>
              <div style="font-size: 0.78rem; color: var(--text-secondary); margin-top: 0.2rem; display: flex; gap: 0.6rem; flex-wrap: wrap;">
                <span>📅 <strong>${this._esc(ev.weekday ? ev.weekday + ', ' : '')}${this._esc(ev.eventDateBr)}</strong></span>
                ${(ev.eventCityRaw || ev.eventCity) ? `<span>📍 ${this._esc(ev.eventCityRaw || ev.eventCity)}</span>` : ''}
                ${ev.clientName
                  ? (() => {
                      const matchedP = this._matchClientFromLogistica(ev.clientName, this._clientsList);
                      return matchedP
                        ? `<span>🏢 ${this._esc(ev.clientName)}</span>`
                        : `<span>🏢 ${this._esc(ev.clientName)}${!isLocked ? ' <span style="color: #d97706; font-weight: 600;" title="Produtor não cadastrado no banco do Core — será sugerida a criação ao importar">(Novo no banco)</span>' : ''}</span>`;
                    })()
                  : ''}
                ${(ev.matchedManagers && ev.matchedManagers.length > 0)
                  ? `<span style="color: #2563eb; font-weight: 600;">👤 Vínculo Core: ${this._esc(ev.matchedManagers.map(m => m.name).join(', '))}</span>`
                  : (ev.managerName ? `<span>👤 ${this._esc(ev.managerName)}</span>` : '')}
                ${(ev.unmatchedManagers && ev.unmatchedManagers.length > 0)
                  ? `<span style="color: #d97706;" title="Gerente sem vínculo cadastrado no Core">⚠️ Sem vínculo: ${this._esc(ev.unmatchedManagers.join(', '))}</span>`
                  : ''}
              </div>
              <div style="display: flex; gap: 0.45rem; flex-wrap: wrap; margin-top: 0.4rem; font-size: 0.75rem;">
                ${isNoTrocoNeeded
                  ? `<span style="padding: 0.18rem 0.55rem; border-radius: 4px; font-weight: 700; background: rgba(239,68,68,0.1); color: #ef4444; border: 1px solid rgba(239,68,68,0.25);">
                      ℹ️ Sem troco pendente na planilha da Logística — este evento não precisa de troco
                     </span>`
                  : `<span style="padding: 0.15rem 0.5rem; border-radius: 4px; font-weight: 700; background: ${hasTroco ? 'rgba(0,176,80,0.15)' : 'rgba(156,163,175,0.15)'}; color: ${hasTroco ? '#00b050' : 'var(--text-secondary)'};">
                      Troco: ${ev.trocoQty}
                     </span>
                     <span style="padding: 0.15rem 0.5rem; border-radius: 4px; font-weight: 600; background: rgba(59,130,246,0.12); color: #3b82f6;">
                      Caixas DUO: ${ev.caixasDuo}${this._esc(duoDetail)}
                     </span>
                     <span style="padding: 0.15rem 0.5rem; border-radius: 4px; font-weight: 600; background: rgba(236,72,153,0.12); color: #db2777;">
                      TAB: ${ev.caixasKilo}
                     </span>
                     <span style="padding: 0.15rem 0.5rem; border-radius: 4px; font-weight: 600; background: rgba(16,185,129,0.12); color: #059669;">
                      Bilheteria: ${ev.bilheteria}
                     </span>
                     <span style="padding: 0.15rem 0.5rem; border-radius: 4px; font-weight: 600; background: rgba(245,158,11,0.14); color: #d97706;">
                      Estacion.: ${ev.estacionamento || 0}
                     </span>`}
              </div>
            </div>
          </div>
          ${isAlreadyCreated
            ? '<span style="padding: 0.35rem 0.75rem; background: rgba(156,163,175,0.16); color: var(--text-secondary); border: 1px solid var(--border-color); border-radius: 6px; font-size: 0.78rem; font-weight: 700; flex-shrink: 0; user-select: none;">🔒 Já Criado</span>'
            : (isNoTrocoNeeded
                ? '<span style="padding: 0.35rem 0.75rem; background: rgba(239,68,68,0.1); color: #ef4444; border: 1px solid rgba(239,68,68,0.3); border-radius: 6px; font-size: 0.78rem; font-weight: 700; flex-shrink: 0; user-select: none;">🚫 Não Precisa de Troco</span>'
                : (isChecked
                    ? '<span style="padding: 0.35rem 0.7rem; background: #2563eb; color: #fff; border-radius: 6px; font-size: 0.78rem; font-weight: 700; flex-shrink: 0;">✓ Marcado</span>'
                    : (!anyChecked
                        ? `<button type="button" data-event-id="${this._esc(ev.id)}" onclick="event.stopPropagation(); calculoTrocoModule.selectLogisticaEvent(this.getAttribute('data-event-id'))" style="padding: 0.4rem 0.8rem; background: #00b050; color: #fff; border: none; border-radius: 6px; font-size: 0.8rem; font-weight: 700; cursor: pointer; flex-shrink: 0;">Selecionar</button>`
                        : '<span style="padding: 0.35rem 0.7rem; border: 1px dashed var(--border-color); color: var(--text-secondary); border-radius: 6px; font-size: 0.78rem; flex-shrink: 0;">+ Marcar</span>')))}
        </div>
      `;
    }).join('');
  },

  toggleLogisticaEventSelection(eventId) {
    if (!this._pendingLogisticaMap) this._pendingLogisticaMap = new Map();
    const key = String(eventId);
    const ev = (this._logisticaEvents || []).find(x => String(x.id) === key);
    if (!ev || ev.alreadyCreated || !this._isLogisticaTrocoPendente(ev)) {
      this._pendingLogisticaMap.delete(key);
      return;
    }
    if (this._pendingLogisticaMap.has(key)) {
      this._pendingLogisticaMap.delete(key);
    } else {
      this._pendingLogisticaMap.set(key, ev);
    }
    this._updateLogisticaModalFooter();
    this.renderLogisticaEventsList();
  },

  clearPendingLogisticaSelection() {
    this._pendingLogisticaMap = new Map();
    this._updateLogisticaModalFooter();
    this.renderLogisticaEventsList();
  },

  _updateLogisticaModalFooter() {
    const infoEl = document.getElementById('ct-logisticaSelectionInfo');
    const confirmBtn = document.getElementById('ct-logisticaConfirmBtn');
    const count = this._pendingLogisticaMap ? this._pendingLogisticaMap.size : 0;

    if (infoEl) {
      if (count === 0) {
        infoEl.innerHTML = 'Clique em <strong>Selecionar</strong> para 1 evento ou marque vários para <strong>Evento com Mais Dias</strong>.';
      } else if (count === 1) {
        infoEl.innerHTML = `<strong>1 evento</strong> marcado • <button type="button" class="no-cooldown" onclick="calculoTrocoModule.clearPendingLogisticaSelection()" style="background:none;border:none;color:#2563eb;cursor:pointer;padding:0;font-size:0.8rem;font-weight:600;text-decoration:underline;">Limpar</button>`;
      } else {
        infoEl.innerHTML = `<strong style="color:#00b050;">${count} eventos marcados</strong> (ativará <em>Evento com Mais Dias</em>) • <button type="button" class="no-cooldown" onclick="calculoTrocoModule.clearPendingLogisticaSelection()" style="background:none;border:none;color:#2563eb;cursor:pointer;padding:0;font-size:0.8rem;font-weight:600;text-decoration:underline;">Limpar</button>`;
      }
    }

    if (confirmBtn) {
      confirmBtn.disabled = count === 0;
      confirmBtn.style.opacity = count === 0 ? '0.5' : '1';
      confirmBtn.textContent = count <= 1
        ? '✅ Importar Evento'
        : `✅ Importar ${count} Eventos (Mais Dias)`;
    }
  },

  confirmLogisticaSelection() {
    if (!this._pendingLogisticaMap || this._pendingLogisticaMap.size === 0) return;
    const selectedList = Array.from(this._pendingLogisticaMap.values())
      .filter(ev => ev && !ev.alreadyCreated && this._isLogisticaTrocoPendente(ev));
    if (selectedList.length === 0) return;
    this._applyLogisticaEvents(selectedList);
  },

  selectLogisticaEvent(eventId) {
    const ev = (this._logisticaEvents || []).find(x => String(x.id) === String(eventId));
    if (!ev || ev.alreadyCreated) return;
    if (!this._isLogisticaTrocoPendente(ev)) {
      if (typeof utils !== 'undefined' && typeof utils.showToast === 'function') {
        utils.showToast('Este evento não está com troco pendente na Logística e não precisa de troco.', 'warning');
      }
      return;
    }
    this._applyLogisticaEvents([ev]);
  },

  _syncMaisDiasCheckbox(isMultiSelect) {
    const chk = document.getElementById('ct-chkMaisDias');
    const lbl = document.getElementById('ct-maisDiasLabel');
    if (chk) {
      if (isMultiSelect) {
        chk.disabled = false;
        chk.checked = true;
      } else {
        chk.checked = false;
        chk.disabled = true;
      }
    }
    if (lbl) {
      lbl.style.opacity = isMultiSelect ? '1' : '0.55';
      lbl.style.cursor = isMultiSelect ? 'pointer' : 'not-allowed';
    }
  },

  _buildCombinedEventName(sortedEvents) {
    if (sortedEvents.length === 1) return sortedEvents[0].eventName || '';
    const stripDay = (name) => String(name || '')
      .replace(/\s*[-–—]?\s*\d+\s*[º°o]?\s*dia\b.*$/i, '')
      .trim();
    const bases = sortedEvents.map(e => stripDay(e.eventName)).filter(Boolean);
    const uniqueBases = [...new Set(bases.map(b => b.toUpperCase()))];
    if (uniqueBases.length === 1 && bases[0]) {
      return `${bases[0]} (${sortedEvents.length} DIAS)`.slice(0, 100);
    }
    const uniqueNames = [...new Set(sortedEvents.map(e => String(e.eventName || '').trim()).filter(Boolean))];
    return uniqueNames.join(' + ').slice(0, 100);
  },

  _matchClientFromLogistica(rawName, clientsList) {
    if (!rawName || !Array.isArray(clientsList) || clientsList.length === 0) return null;
    const norm = s => String(s || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const stopWords = new Set(['producoes', 'producao', 'eventos', 'events', 'evento', 'agencia', 'buffet', 'hall', 'beach', 'club', 'espaco', 'de', 'do', 'da', 'dos', 'das', 'ltda', 'me', 'eireli']);
    const stripGeneric = s => norm(s).split(' ').filter(w => w && !stopWords.has(w)).join(' ');

    const targetNorm = norm(rawName);
    if (!targetNorm) return null;

    // 1. Igualdade direta (ex: ACIUBÁ -> ACIUBA, FORRÓ DO PAULO -> FORRO DO PAULO)
    const exact = clientsList.find(c => norm(c.name) === targetNorm);
    if (exact) return exact;

    // 2. Igualdade sem sufixos genéricos (ex: DELTA PRODUÇÕES -> DELTA, ARENA EVENTOS -> ARENA, AGENCIA FCA -> FCA)
    const targetStripped = stripGeneric(rawName);
    if (targetStripped) {
      const strippedMatches = clientsList.filter(c => stripGeneric(c.name) === targetStripped);
      if (strippedMatches.length === 1) return strippedMatches[0];
    }

    // 3. Contenção por palavras completas priorizando nomes mais específicos (ex: ARENA PRAIA PN -> ARENA PRAIA antes de ARENA)
    const targetWords = new Set(targetNorm.split(' ').filter(Boolean));
    const sortedClients = [...clientsList].sort((a, b) => norm(b.name).length - norm(a.name).length);
    for (const c of sortedClients) {
      const cWords = norm(c.name).split(' ').filter(Boolean);
      if (cWords.length > 0 && cWords.every(w => w.length >= 3 && targetWords.has(w))) {
        return c;
      }
    }

    return null;
  },

  async _applyLogisticaEvents(eventsList) {
    const validEvents = Array.isArray(eventsList)
      ? eventsList.filter(ev => ev && !ev.alreadyCreated && this._isLogisticaTrocoPendente(ev))
      : [];
    if (validEvents.length === 0) return;

    const sorted = [...validEvents].sort((a, b) => String(a.eventDate || '').localeCompare(String(b.eventDate || '')));
    const isMulti = sorted.length > 1;
    this._selectedLogisticaEvents = sorted;

    // Agregar dados de todos os eventos selecionados
    let totalTrocoQty = 0;
    let totalCaixasDuo = 0;
    let totalCaixasKilo = 0;
    let totalBilheteria = 0;
    let totalEstacionamento = 0;
    const mgrMap = new Map();
    const unmatchedSet = new Set();
    const citiesSet = new Set();
    const rawCitiesSet = new Set();
    let firstLocation = '';
    let firstDefaultVenue = '';
    let firstEmail = '';
    let firstOrganizers = '';
    let firstLogisticaClientId = null;

    sorted.forEach(ev => {
      totalTrocoQty += Number(ev.trocoQty) || 0;
      totalCaixasDuo += Number(ev.caixasDuo) || 0;
      totalCaixasKilo += Number(ev.caixasKilo) || 0;
      totalBilheteria += Number(ev.bilheteria) || 0;
      totalEstacionamento += Number(ev.estacionamento) || 0;
      (ev.matchedManagers || []).forEach(m => {
        if (m && m.id !== undefined) mgrMap.set(String(m.id), m);
      });
      (ev.unmatchedManagers || []).forEach(u => { if (u) unmatchedSet.add(u); });

      const pd = ev.producerData || {};
      const cityCandidates = String(pd.cities || ev.eventCity || '')
        .split(',')
        .map(s => s.trim().toUpperCase())
        .filter(Boolean);
      cityCandidates.forEach(c => citiesSet.add(c));
      if (ev.eventCityRaw || pd.cityRaw) {
        rawCitiesSet.add(String(ev.eventCityRaw || pd.cityRaw).trim());
      }
      if (!firstLocation && (ev.eventLocation || pd.location)) {
        firstLocation = String(ev.eventLocation || pd.location).trim();
      }
      if (!firstDefaultVenue && pd.defaultVenue) {
        firstDefaultVenue = String(pd.defaultVenue).trim();
      }
      if (!firstEmail && pd.email) {
        firstEmail = String(pd.email).trim();
      }
      if (!firstOrganizers && pd.organizers) {
        firstOrganizers = String(pd.organizers).trim();
      }
      if (!firstLogisticaClientId && (ev.logisticaClientId || pd.clientId)) {
        firstLogisticaClientId = String(ev.logisticaClientId || pd.clientId).trim();
      }
    });

    const combinedManagers = Array.from(mgrMap.values());
    const firstDateBr = sorted[0].eventDateBr || '';
    const lastDateBr = sorted[sorted.length - 1].eventDateBr || '';
    const dateRangeBr = (isMulti && firstDateBr && lastDateBr && firstDateBr !== lastDateBr)
      ? `${firstDateBr} a ${lastDateBr}`
      : firstDateBr;
    const resolvedClientName = (sorted.find(e => e.clientName)?.clientName) || '';

    const combined = {
      id: sorted.map(e => e.id).join(','),
      isMulti,
      eventsCount: sorted.length,
      eventName: this._buildCombinedEventName(sorted),
      eventDate: sorted[0].eventDate || '',
      eventDateBr: dateRangeBr,
      clientName: resolvedClientName,
      logisticaClientId: firstLogisticaClientId,
      eventCity: Array.from(citiesSet).join(', '),
      eventCityRaw: Array.from(rawCitiesSet).join(', '),
      eventLocation: firstLocation || firstDefaultVenue || '',
      producerData: {
        name: resolvedClientName,
        clientId: firstLogisticaClientId,
        cities: Array.from(citiesSet).join(', '),
        citiesRaw: Array.from(rawCitiesSet).join(', '),
        location: firstLocation || firstDefaultVenue || '',
        defaultVenue: firstDefaultVenue,
        email: firstEmail,
        organizers: firstOrganizers
      },
      trocoQty: totalTrocoQty,
      caixasDuo: totalCaixasDuo,
      caixasKilo: totalCaixasKilo,
      bilheteria: totalBilheteria,
      estacionamento: totalEstacionamento,
      matchedManagers: combinedManagers,
      matchedManagerIds: combinedManagers.map(m => m.id),
      unmatchedManagers: Array.from(unmatchedSet)
    };

    this._selectedLogisticaEvent = combined;
    this._manualOverrides = {};

    // Ativar checkbox "EVENTO COM MAIS DIAS" SOMENTE quando houver seleção múltipla
    this._syncMaisDiasCheckbox(isMulti);

    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = val;
    };

    setVal('ct-b3', 'Médio');
    setVal('ct-b4', combined.caixasDuo || 0);
    setVal('ct-b5', combined.caixasKilo || 0);
    setVal('ct-b6', combined.bilheteria || 0);
    setVal('ct-b7', combined.estacionamento || 0);
    setVal('ct-b8', 10);
    setVal('ct-b9', 10);
    document.querySelectorAll('.ct-chk-b8, .ct-chk-b9').forEach(chk => {
      chk.checked = parseFloat(chk.value) === 10;
    });

    // Garantir que a lista de parceiros B2B esteja carregada antes do match
    if (!Array.isArray(this._clientsList) || this._clientsList.length === 0) {
      try {
        const cRes = await app.apiRequest('/api/clients');
        if (cRes.ok) {
          this._clientsList = await cRes.json();
        }
      } catch (e) {
        console.error('Erro ao buscar parceiros para vínculo:', e);
      }
    }

    // Vincular parceiro automaticamente caso exista equivalência na base B2B do Core
    let matchedClient = combined.clientName
      ? this._matchClientFromLogistica(combined.clientName, this._clientsList)
      : null;

    // Caso não tenha encontrado na lista em cache, atualiza a lista do banco antes de sugerir criação
    if (combined.clientName && !matchedClient) {
      try {
        const freshRes = await app.apiRequest('/api/clients');
        if (freshRes.ok) {
          this._clientsList = await freshRes.json();
          matchedClient = this._matchClientFromLogistica(combined.clientName, this._clientsList);
        }
      } catch (e) {
        console.error('Erro ao revalidar parceiros no banco:', e);
      }
    }

    combined.matchedClientName = matchedClient ? matchedClient.name : null;

    if (matchedClient) {
      this._selectPartner(matchedClient.name, false);
    } else {
      setVal('ct-partnerInput', '');
      this.onPartnerChange(true);
    }

    this._updateLogisticaBanner();
    this.calculate();
    this.closeLogisticaModal();

    const importMsg = isMulti
      ? `${sorted.length} eventos importados como "${combined.eventName}" (Evento com Mais Dias)!`
      : `Evento "${combined.eventName}" importado da Logística!`;
    if (typeof app.showToast === 'function') {
      app.showToast(importMsg);
    } else if (typeof utils !== 'undefined' && typeof utils.showToast === 'function') {
      utils.showToast(importMsg, 'success');
    }

    // Se o evento da Logística possui produtor e ele não está cadastrado no banco do Core,
    // sugerir automaticamente a criação desse produtor com os dados vindos da Logística.
    if (combined.clientName && !matchedClient) {
      this.openSuggestProducerModal();
    }
  },

  clearLogisticaSelection() {
    this._selectedLogisticaEvent = null;
    this._selectedLogisticaEvents = [];
    this._pendingLogisticaMap = new Map();
    this.closeSuggestProducerModal();
    this._syncMaisDiasCheckbox(false);
    this._updateLogisticaBanner();
    this._updateCreateModalProducerSuggestion();
    this.calculate();
  },

  _hasUnmatchedLogisticaProducer() {
    const ev = this._selectedLogisticaEvent;
    if (!ev || !ev.clientName) return false;
    if (ev.matchedClientName) return false;
    const matchedInList = this._matchClientFromLogistica(ev.clientName, this._clientsList);
    if (matchedInList) return false;
    const pInput = document.getElementById('ct-partnerInput');
    if (pInput && pInput.value && Array.isArray(this._clientsList)) {
      const manualMatch = this._clientsList.find(c => c.name.toLowerCase().trim() === pInput.value.toLowerCase().trim());
      if (manualMatch) return false;
    }
    return true;
  },

  handleNewPartnerClick() {
    if (this._hasUnmatchedLogisticaProducer()) {
      this.openSuggestProducerModal();
      return;
    }
    if (window.clientesModule && typeof clientesModule.openCreateModal === 'function') {
      clientesModule.openCreateModal();
    }
  },

  _updateCreateModalProducerSuggestion() {
    const box = document.getElementById('ct-modalProducerSuggestionBox');
    if (!box) return;
    const ev = this._selectedLogisticaEvent;
    const select = document.getElementById('ct-modalClientSelect');
    const hasSelectedInModal = Boolean(select && select.value);

    if (!ev || !ev.clientName || hasSelectedInModal || !this._hasUnmatchedLogisticaProducer()) {
      box.style.display = 'none';
      box.innerHTML = '';
      return;
    }

    const cityInfo = ev.eventCity ? ` (${this._esc(ev.eventCity)})` : '';
    box.innerHTML = `
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap; padding: 0.45rem 0.6rem; background: rgba(245, 158, 11, 0.12); border: 1px solid rgba(245, 158, 11, 0.38); border-radius: 6px; font-size: 0.78rem; color: var(--text-color);">
        <span>💡 Produtor <strong>${this._esc(ev.clientName)}</strong>${cityInfo} não está no banco.</span>
        <button type="button" class="no-cooldown" onclick="calculoTrocoModule.openSuggestProducerModal()" style="padding: 0.22rem 0.55rem; background: #00b050; color: #fff; border: none; border-radius: 5px; font-size: 0.74rem; font-weight: 700; cursor: pointer; white-space: nowrap;">+ Criar com Dados da Logística</button>
      </div>
    `;
    box.style.display = 'block';
  },

  openSuggestProducerModal() {
    const ev = this._selectedLogisticaEvent;
    const modal = document.getElementById('ct-sugerirProdutorModal');
    if (!ev || !ev.clientName || !modal) return;

    const pd = ev.producerData || {};
    const suggestedName = String(pd.name || ev.clientName || '').trim().toUpperCase();
    const suggestedCities = String(pd.cities || ev.eventCity || '').trim().toUpperCase();
    const currentFluxo = this._normalizePartnerFluxo(document.getElementById('ct-b3')?.value || 'Médio');

    const noteParts = [];
    if (pd.location || ev.eventLocation) {
      noteParts.push(`LOCAL: ${String(pd.location || ev.eventLocation).trim().toUpperCase()}`);
    }
    if (pd.email) {
      noteParts.push(`EMAIL: ${String(pd.email).trim().toUpperCase()}`);
    }
    if (pd.organizers && pd.organizers.trim().toUpperCase() !== suggestedName) {
      noteParts.push(`RESPONSÁVEL: ${String(pd.organizers).trim().toUpperCase()}`);
    }
    const suggestedNotes = noteParts.join(' | ');

    const summaryEl = document.getElementById('ct-suggestProdLogisticaSummary');
    if (summaryEl) {
      const summaryRows = [
        `<div><strong>Evento:</strong> ${this._esc(ev.eventName)}${ev.eventDateBr ? ' (' + this._esc(ev.eventDateBr) + ')' : ''}</div>`,
        `<div><strong>Produtor na Logística:</strong> ${this._esc(pd.name || ev.clientName)}</div>`
      ];
      if (pd.citiesRaw || suggestedCities) {
        summaryRows.push(`<div><strong>Cidade:</strong> ${this._esc(pd.citiesRaw || suggestedCities)}</div>`);
      }
      if (pd.location || ev.eventLocation) {
        summaryRows.push(`<div><strong>Local:</strong> ${this._esc(pd.location || ev.eventLocation)}</div>`);
      }
      if (pd.email) {
        summaryRows.push(`<div><strong>E-mail:</strong> ${this._esc(pd.email)}</div>`);
      }
      summaryEl.innerHTML = `<div style="font-size: 0.7rem; font-weight: 700; text-transform: uppercase; color: #2563eb; margin-bottom: 0.25rem; letter-spacing: 0.03em;">Dados Importados da Logística</div>${summaryRows.join('')}`;
    }

    const nameEl = document.getElementById('ct-suggestProdName');
    const citiesEl = document.getElementById('ct-suggestProdCities');
    const fluxoEl = document.getElementById('ct-suggestProdFluxo');
    const notesEl = document.getElementById('ct-suggestProdNotes');
    const errorEl = document.getElementById('ct-suggestProdError');
    const btnEl = document.getElementById('ct-btnConfirmSuggestProducer');

    if (nameEl) nameEl.value = suggestedName;
    if (citiesEl) citiesEl.value = suggestedCities;
    if (fluxoEl) fluxoEl.value = currentFluxo;
    if (notesEl) notesEl.value = suggestedNotes;
    if (errorEl) {
      errorEl.style.display = 'none';
      errorEl.textContent = '';
    }
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.textContent = '✅ Criar Produtor e Vincular';
    }

    modal.style.display = 'flex';
    setTimeout(() => {
      if (citiesEl && !citiesEl.value) citiesEl.focus();
      else if (nameEl) nameEl.focus();
    }, 80);
  },

  closeSuggestProducerModal() {
    const modal = document.getElementById('ct-sugerirProdutorModal');
    if (modal) modal.style.display = 'none';
  },

  async confirmCreateSuggestedProducer() {
    if (this._savingSuggestedProducer) return;

    const nameEl = document.getElementById('ct-suggestProdName');
    const citiesEl = document.getElementById('ct-suggestProdCities');
    const fluxoEl = document.getElementById('ct-suggestProdFluxo');
    const notesEl = document.getElementById('ct-suggestProdNotes');
    const errorEl = document.getElementById('ct-suggestProdError');
    const btnEl = document.getElementById('ct-btnConfirmSuggestProducer');

    const name = String(nameEl?.value || '').trim().toUpperCase();
    const cities = String(citiesEl?.value || '').trim().toUpperCase();
    const fluxo_especie = this._normalizePartnerFluxo(fluxoEl?.value || 'Médio');
    const notes = String(notesEl?.value || '').trim();

    if (!name) {
      if (errorEl) {
        errorEl.textContent = 'O nome do produtor é obrigatório.';
        errorEl.style.display = 'block';
      }
      if (nameEl) nameEl.focus();
      return;
    }

    // Evitar duplicidade caso já exista um parceiro com exatamente o mesmo nome no banco
    const normCheck = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const alreadyExisting = (this._clientsList || []).find(c => normCheck(c.name) === normCheck(name));
    if (alreadyExisting) {
      if (this._selectedLogisticaEvent) {
        this._selectedLogisticaEvent.matchedClientName = alreadyExisting.name;
      }
      this.reloadClientsDropdown(alreadyExisting.id);
      this._selectPartner(alreadyExisting.name, false, false);
      this._updateLogisticaBanner();
      this._updateCreateModalProducerSuggestion();
      this.closeSuggestProducerModal();
      if (typeof utils !== 'undefined' && typeof utils.showToast === 'function') {
        utils.showToast(`Parceiro "${alreadyExisting.name}" já estava cadastrado e foi vinculado!`, 'info');
      }
      return;
    }

    this._savingSuggestedProducer = true;
    if (errorEl) errorEl.style.display = 'none';
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = 'Salvando...';
    }

    try {
      const res = await app.apiRequest('/api/clients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, cities, notes, fluxo_especie })
      });

      const savedData = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(savedData.error || 'Erro ao criar produtor no banco.');
      }

      if (!Array.isArray(this._clientsList)) this._clientsList = [];
      const existingIdx = this._clientsList.findIndex(c => String(c.id) === String(savedData.id));
      if (existingIdx >= 0) {
        this._clientsList[existingIdx] = savedData;
      } else {
        this._clientsList.push(savedData);
      }
      this._clientsList.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));

      // Atualizar também a lista de eventos da Logística na tela caso haja outros eventos do mesmo produtor
      if (this._selectedLogisticaEvent) {
        this._selectedLogisticaEvent.matchedClientName = savedData.name;
      }

      this.reloadClientsDropdown(savedData.id);
      this._selectPartner(savedData.name, false, false);
      this._updateLogisticaBanner();
      this._updateCreateModalProducerSuggestion();

      if (window.clientesModule && typeof clientesModule.loadClients === 'function') {
        clientesModule.loadClients();
      }

      this.closeSuggestProducerModal();

      const msg = `Produtor "${savedData.name}" criado com os dados da Logística e vinculado ao troco!`;
      if (typeof utils !== 'undefined' && typeof utils.showToast === 'function') {
        utils.showToast(msg, 'success');
      } else if (typeof app.showToast === 'function') {
        app.showToast(msg);
      }
    } catch (err) {
      console.error('Erro ao criar produtor sugerido:', err);
      if (errorEl) {
        errorEl.textContent = err.message || 'Falha na comunicação com o servidor.';
        errorEl.style.display = 'block';
      }
    } finally {
      this._savingSuggestedProducer = false;
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.textContent = '✅ Criar Produtor e Vincular';
      }
    }
  },

  _updateLogisticaBanner() {
    const banner = document.getElementById('ct-logisticaSelectedBanner');
    if (!banner) return;
    const ev = this._selectedLogisticaEvent;
    const prodAlertEl = document.getElementById('ct-logisticaBannerProducerAlert');
    if (!ev) {
      banner.style.display = 'none';
      if (prodAlertEl) {
        prodAlertEl.style.display = 'none';
        prodAlertEl.innerHTML = '';
      }
      return;
    }
    const nameEl = document.getElementById('ct-logisticaBannerName');
    const metaEl = document.getElementById('ct-logisticaBannerMeta');
    if (nameEl) {
      const multiTag = ev.isMulti ? `[${ev.eventsCount} Eventos / Mais Dias] ` : '';
      nameEl.textContent = `${multiTag}${ev.eventName}${ev.eventDateBr ? ' (' + ev.eventDateBr + ')' : ''}`;
    }
    if (metaEl) {
      const cityText = (ev.eventCityRaw || ev.eventCity)
        ? ` • Cidade: ${ev.eventCityRaw || ev.eventCity}`
        : '';
      const clientText = ev.clientName
        ? (ev.matchedClientName
            ? ` • Parceiro: ${ev.matchedClientName}`
            : ` • Produtor: ${ev.clientName} (sem cadastro B2B)`)
        : '';
      const mgrText = (ev.matchedManagers && ev.matchedManagers.length > 0)
        ? ` • Gerente(s): ${ev.matchedManagers.map(m => m.name).join(', ')}`
        : '';
      metaEl.textContent = `Linha Troco: ${ev.trocoQty} • Caixas DUO: ${ev.caixasDuo} • TAB: ${ev.caixasKilo} • Bilheteria: ${ev.bilheteria} • Estacion.: ${ev.estacionamento || 0}${cityText}${clientText}${mgrText}`;
    }
    if (prodAlertEl) {
      if (this._hasUnmatchedLogisticaProducer()) {
        const cityBadge = ev.eventCity ? ` (${this._esc(ev.eventCity)})` : '';
        prodAlertEl.innerHTML = `
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap; padding: 0.42rem 0.6rem; background: rgba(245, 158, 11, 0.14); border: 1px solid rgba(245, 158, 11, 0.4); border-radius: 6px;">
            <span style="font-size: 0.78rem; color: var(--text-color);">
              ⚠️ Produtor <strong style="color: #d97706;">${this._esc(ev.clientName)}</strong>${cityBadge} ainda não está no banco.
            </span>
            <button type="button" class="no-cooldown" onclick="calculoTrocoModule.openSuggestProducerModal()" style="padding: 0.25rem 0.65rem; background: #00b050; color: #fff; border: none; border-radius: 5px; font-size: 0.75rem; font-weight: 700; cursor: pointer; white-space: nowrap;">
              ➕ Criar Produtor com Dados da Logística
            </button>
          </div>
        `;
        prodAlertEl.style.display = 'block';
      } else {
        prodAlertEl.style.display = 'none';
        prodAlertEl.innerHTML = '';
      }
    }
    banner.style.display = 'block';
  },

  async openCloneModal() {
      const modal = document.getElementById('ct-clonarModal');
      const input = document.getElementById('ct-modalCloneInput');
      const datalist = document.getElementById('ct-modalCloneDatalist');
      if (modal) modal.style.display = 'flex';
      if (input && datalist) {
          input.value = '';
          datalist.innerHTML = '';
          try {
              const res = await app.apiRequest('/api/assemblies?simple=true');
              if(res.ok) {
                  const items = await res.json();
                  this._cachedAssemblies = items;
                  
                  // Sort descending by created_at
                  const sorted = items.sort((a,b) => new Date(b.created_at) - new Date(a.created_at));
                  
                  // Take the top 100 most recent events
                  const recentItems = sorted.slice(0, 100);
                  
                  // Formato do valor: "Nome do Evento (14/05/2026) - ID:123"
                  datalist.innerHTML = recentItems.map(a => `<option value="${this._esc(a.event_name || 'Sem nome')} (${new Date(a.created_at).toLocaleDateString('pt-BR')}) - ID:${a.id}">`).join('');
              }
          } catch(e) {
              console.error(e);
          }
      }
  },

  confirmClone() {
      const input = document.getElementById('ct-modalCloneInput');
      if(!input || !input.value) {
          alert("Busque ou selecione um evento.");
          return;
      }
      
      const match = input.value.match(/- ID:(\d+)$/);
      if (!match) {
          alert("Por favor, selecione uma opção válida da lista (precisa conter o ID).");
          return;
      }
      
      const id = parseInt(match[1], 10);
      const a = (this._cachedAssemblies || []).find(x => x.id === id);
      if(!a) {
          alert("Evento não encontrado.");
          return;
      }
      
      const newResults = {
          moedasMiudas: { label: 'Moedas Miudas', minR: 0, idealR: 0, qtd: 0, arred: 0 },
          moeda050: { label: 'Moeda - R$ 0,50', minR: 0, idealR: 0, qtd: 0, arred: 0 },
          moeda100: { label: 'Moeda - R$ 1,00', minR: 0, idealR: 0, qtd: 0, arred: 0 },
          nota2:    { label: 'Nota 2', minR: 0, idealR: 0, qtd: 0, arred: 0 },
          nota5:    { label: 'Nota 5', minR: 0, idealR: 0, qtd: 0, arred: 0 },
          nota10:   { label: 'Nota 10', minR: 0, idealR: 0, qtd: 0, arred: 0 },
          nota20:   { label: 'Nota 20', minR: 0, idealR: 0, qtd: 0, arred: 0 },
          bloco:    { label: 'Bloquinho', minR: 0, idealR: 0, qtd: 0, arred: 0 }
      };

      let boxData = a.box_data || [];
      if(typeof boxData === 'string') {
          try { boxData = JSON.parse(boxData); } catch(e) { boxData = []; }
          if (typeof boxData === 'string') {
              try { boxData = JSON.parse(boxData); } catch(e) { boxData = []; }
          }
      }
      if (!Array.isArray(boxData)) boxData = [];

      let totalTroco = 0;
      const clonedOverrides = {};
      boxData.forEach(item => {
          for(const k in newResults) {
              const normalize = (str) => (str || '').toString().toLowerCase().replace(/[^a-z0-9]/g, '');
              const label1 = normalize(newResults[k].label);
              const label2 = normalize(item.tipo);
              if(label1 === label2) {
                  newResults[k].minR = item.blocos;
                  newResults[k].qtd = item.valor;
                  clonedOverrides[k] = item.blocos;
                  totalTroco += item.valor;
              }
          }
      });
      
      if (totalTroco === 0 && a.total_value) {
          totalTroco = parseFloat(a.total_value);
      }
      
      this._lastResults = newResults;
      this._lastTotalTroco = totalTroco;
      
      // Load event parameters if they exist to make the math roughly match if they edit
      if(a.event_parameters) {
          try {
             let p = a.event_parameters;
             if(typeof p === 'string') p = JSON.parse(p);
             
             document.getElementById('ct-b3').value = p.fluxo_especie || "Médio";
             document.getElementById('ct-b4').value = p.caixas_duo || 0;
             document.getElementById('ct-b5').value = p.caixas_kilo || 0;
             document.getElementById('ct-b6').value = p.bilheteria || 0;
             document.getElementById('ct-b7').value = p.estacionamento || 0;
             
             if(p.vlr_bilhet !== undefined) document.getElementById('ct-b8').value = p.vlr_bilhet;
             if(p.vlr_estacion !== undefined) document.getElementById('ct-b9').value = p.vlr_estacion;
             if(p.moeda_quebrada !== undefined) document.getElementById('ct-b10').value = p.moeda_quebrada;
             if(p.tipo1 !== undefined) document.getElementById('ct-b11').value = p.tipo1;
             if(p.tipo2 !== undefined) document.getElementById('ct-b12').value = p.tipo2;
             if(p.tipo3 !== undefined) document.getElementById('ct-b13').value = p.tipo3;
             if(p.tipo4 !== undefined) document.getElementById('ct-b14').value = p.tipo4;
             if(p.atracao_famosa !== undefined) document.getElementById('ct-b15').value = p.atracao_famosa;
             if(p.tipo5 !== undefined) document.getElementById('ct-b16').value = p.tipo5;
             if(p.tipo6 !== undefined) document.getElementById('ct-b17').value = p.tipo6;
             
             // Sincronizar checkboxes (5/10) com os valores ocultos clonados
             ['b8', 'b9'].forEach(f => {
               const hiddenVal = parseFloat(document.getElementById(`ct-${f}`).value) || 0;
               document.querySelectorAll(`.ct-chk-${f}`).forEach(c => { c.checked = parseFloat(c.value) === hiddenVal; });
             });
          } catch(e){}
      } else {
         document.getElementById('ct-b3').value = "Médio"; 
      }

      // Preservar os blocos clonados como overrides manuais após preencher os inputs
      this._lastInputs = JSON.stringify([
          this.getStr('ct-b3') || '',
          this.getNum('ct-b4'),
          this.getNum('ct-b5'),
          this.getNum('ct-b6'),
          this.getNum('ct-b7'),
          this.getNum('ct-b8'),
          this.getNum('ct-b9')
      ]);
      this._manualOverrides = Object.keys(clonedOverrides).length > 0 ? clonedOverrides : {};

      // Recalcular com base nos parâmetros e overrides clonados
      this.calculate();

      if (a.client_name) {
          this._selectPartner(a.client_name, true, true);
      } else {
          const pInput = document.getElementById('ct-partnerInput');
          if (pInput) pInput.value = '';
          this.onPartnerChange(true);
      }

      document.getElementById('ct-clonarModal').style.display = 'none';
      this.clearLogisticaSelection();
      
      // Auto open Create Modal to let user give it a new name
      this.openCreateModal();
      document.getElementById('ct-modalEventName').value = a.event_name + " (Cópia)";
  },

  async confirmCreateMontagem() {
    if (this._creatingMontagem) return;
    const eventName = document.getElementById('ct-modalEventName').value.trim();
    const errorEl = document.getElementById('ct-modalError');
    
    if (!eventName) {
      errorEl.textContent = 'O nome do evento é obrigatório.';
      errorEl.style.display = 'block';
      return;
    }

    // Verificar duplicidade: não permitir 2 previsões com o mesmo nome de evento (não concluídas)
    if (typeof montagem !== 'undefined' && montagem.historyData) {
      const duplicado = montagem.historyData.find(a => 
        (a.event_name || '').toLowerCase().trim() === eventName.toLowerCase() &&
        a.status !== 'concluido'
      );
      if (duplicado) {
        errorEl.textContent = `Já existe uma previsão de troco para "${eventName}" que ainda não foi concluída.`;
        errorEl.style.display = 'block';
        return;
      }
    }

    const qtdBilheteria = parseFloat(document.getElementById('ct-b6').value) || 0;
    const vlrBilheteria = parseFloat(document.getElementById('ct-b8').value) || 0;
    const qtdEstacionamento = parseFloat(document.getElementById('ct-b7').value) || 0;
    const vlrEstacionamento = parseFloat(document.getElementById('ct-b9').value) || 0;

    if (qtdBilheteria > 0) {
      if (vlrBilheteria <= 0 || vlrBilheteria % 5 !== 0) {
        errorEl.textContent = 'O Valor da Bilheteria (Vlr Bilhet.) é obrigatório e deve ser múltiplo de 5 ou 10.';
        errorEl.style.display = 'block';
        return;
      }
    }

    if (qtdEstacionamento > 0) {
      if (vlrEstacionamento <= 0 || vlrEstacionamento % 5 !== 0) {
        errorEl.textContent = 'O Valor do Estacionamento (Vlr Estac.) é obrigatório e deve ser múltiplo de 5 ou 10.';
        errorEl.style.display = 'block';
        return;
      }
    }

    const totalTroco = this._lastTotalTroco || 0;
    const results = this._lastResults || {};

    // Build previsao breakdown per type
    const previsaoTroco = [];
    for (const key in results) {
      const r = results[key];
      const qtd = Math.round(r.qtd || 0);
      const blocos = Math.round(r.minR || 0);
      if (qtd > 0) {
        previsaoTroco.push({ tipo: r.label, blocos: blocos, valor: qtd });
      }
    }

    const clientSelect = document.getElementById('ct-modalClientSelect');
    const clientId = clientSelect ? clientSelect.value : null;
    let clientName = null;
    if (clientId && clientSelect.options[clientSelect.selectedIndex]) {
        clientName = clientSelect.options[clientSelect.selectedIndex].text;
    }

    const eventParameters = {
        fluxo_especie: document.getElementById('ct-b3').value || '',
        caixas_duo: parseFloat(document.getElementById('ct-b4').value) || 0,
        caixas_kilo: parseFloat(document.getElementById('ct-b5').value) || 0,
        bilheteria: parseFloat(document.getElementById('ct-b6').value) || 0,
        estacionamento: parseFloat(document.getElementById('ct-b7').value) || 0,
        vlr_bilhet: parseFloat(document.getElementById('ct-b8').value) || 0,
        vlr_estacion: parseFloat(document.getElementById('ct-b9').value) || 0,
        moeda_quebrada: parseFloat(document.getElementById('ct-b10').value) || 0,
        tipo1: parseFloat(document.getElementById('ct-b11').value) || 0,
        tipo2: parseFloat(document.getElementById('ct-b12').value) || 0,
        tipo3: parseFloat(document.getElementById('ct-b13').value) || 0,
        tipo4: parseFloat(document.getElementById('ct-b14').value) || 0,
        atracao_famosa: document.getElementById('ct-b15').value || '',
        tipo5: parseFloat(document.getElementById('ct-b16').value) || 0,
        tipo6: parseFloat(document.getElementById('ct-b17').value) || 0,
        manager_ids: this._selectedManagerIds || [],
        logistica_event_ids: Array.isArray(this._selectedLogisticaEvents)
            ? this._selectedLogisticaEvents.map(e => String(e.id)).filter(Boolean)
            : [],
        logistica_base_event_ids: Array.isArray(this._selectedLogisticaEvents)
            ? this._selectedLogisticaEvents.map(e => e.baseEventId ? String(e.baseEventId) : '').filter(id => id && !id.startsWith('pending_'))
            : [],
        event_date: (() => {
            const d = document.getElementById('ct-modalEventDay');
            const m = document.getElementById('ct-modalEventMonth');
            const y = document.getElementById('ct-modalEventYear');
            if (d && m && y && d.value && m.value && y.value) {
                return `${y.value}-${String(m.value).padStart(2, '0')}-${String(d.value).padStart(2, '0')}`;
            }
            return null;
        })()
    };

    this._creatingMontagem = true;
    try {
      const payload = {
        event_id: utils.generateUUID(),
        event_name: eventName,
        total_value: totalTroco,
        loose_change: 0,
        box_count: 0,
        box_data: previsaoTroco,
        scanned_labels: [],
        client_id: clientId,
        client_name: clientName,
        event_parameters: eventParameters
      };

      const response = await app.apiRequest('/api/assemblies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (response.ok) {
        const respData = await response.json().catch(() => ({}));
        this.closeCreateModal();
        const successMsg = respData && respData.logisticaSynced
          ? `Previsão de troco para "${eventName}" criada e atualizada para Troco OK na Logística!`
          : `Previsão de troco para "${eventName}" criada com sucesso!`;
        if (typeof app.showToast === 'function') {
          app.showToast(successMsg);
        } else if (typeof utils !== 'undefined' && typeof utils.showToast === 'function') {
          utils.showToast(successMsg, 'success');
        } else {
          alert(successMsg);
        }
        // Reset event parameters
        const defaultValues = {
          'ct-b3': 'Médio',
          'ct-b4': '0',
          'ct-b5': '0',
          'ct-b6': '0',
          'ct-b7': '0',
          'ct-b8': '10',
          'ct-b9': '10',
          'ct-b10': '1',
          'ct-b11': '',
          'ct-b12': '',
          'ct-b13': '',
          'ct-b14': '',
          'ct-b15': 'Não',
          'ct-b16': '',
          'ct-b17': ''
        };
        for (const [id, val] of Object.entries(defaultValues)) {
          const el = document.getElementById(id);
          if (el) el.value = val;
        }

        // Marcar eventos recém-criados como bloqueados localmente e sinalizar atualização na próxima abertura do modal
        if (Array.isArray(this._selectedLogisticaEvents) && Array.isArray(this._logisticaEvents)) {
          const createdIds = new Set(this._selectedLogisticaEvents.map(e => String(e.id)));
          this._logisticaEvents.forEach(ev => {
            if (ev && createdIds.has(String(ev.id))) ev.alreadyCreated = true;
          });
        }
        this._logisticaNeedsRefresh = true;

        // Limpar vínculo de evento da Logística, parceiro e restaurar padrão 10 nos checkboxes de bilheteria e estacionamento
        this.clearLogisticaSelection();
        const partnerInput = document.getElementById('ct-partnerInput');
        if (partnerInput) partnerInput.value = '';
        this._selectedPartnerAverage = null;
        const parceiroRow = document.getElementById('ct-mediaParceiroRow');
        if (parceiroRow) parceiroRow.style.display = 'none';
        const partnerAlert = document.getElementById('ct-partnerAlert');
        if (partnerAlert) partnerAlert.style.display = 'none';

        // Restaurar padrão 10 marcado em bilheteria e estacionamento
        document.querySelectorAll('.ct-chk-b8, .ct-chk-b9').forEach(chk => {
          chk.checked = parseFloat(chk.value) === 10;
        });
        
        // Trigger recalculation to zero the results table
        this.calculate();
      } else {
        const data = await response.json();
        errorEl.textContent = data.error || 'Erro ao criar previsão.';
        errorEl.style.display = 'block';
      }
    } catch (error) {
      console.error('Erro ao criar previsão de troco:', error);
      errorEl.textContent = 'Falha: ' + (error.message || 'Erro de comunicação com o servidor.');
      errorEl.style.display = 'block';
    } finally {
      this._creatingMontagem = false;
    }
  }
};

window.calculoTrocoModule = calculoTrocoModule;
