const fs = require('fs');

let html = fs.readFileSync('public/index.html', 'utf8');

const navReplacement = `$1
        <button class="nav-item" data-view="extratoFinanceiro" onclick="app.switchTab('extratoFinanceiro')">
          <span class="nav-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="2" y="4" width="20" height="16" rx="2" ry="2"></rect>
              <line x1="2" y1="10" x2="22" y2="10"></line>
              <line x1="6" y1="16" x2="6.01" y2="16"></line>
              <line x1="10" y1="16" x2="10.01" y2="16"></line>
            </svg>
          </span> <span class="nav-item-text">Extrato Financeiro</span>
        </button>`;

html = html.replace(/(<button class="nav-item" data-view="fluxo" onclick="app\.switchTab\('fluxo'\)">[\s\S]*?<\/button>)/, navReplacement);

const viewReplacement = `$1

      <!-- View: Extrato Financeiro -->
      <div id="extratoFinanceiroView" class="view-content hidden">
        <div class="card">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem;">
            <h2>Extrato Financeiro</h2>
            <div>
                <button class="btn btn-primary" onclick="extrato.openAddModal()" style="margin-right: 0.5rem;">+ Adicionar Lançamento</button>
                <button class="btn btn-secondary" onclick="extrato.load()" title="Atualizar">🔄</button>
            </div>
          </div>

          <!-- Filtros de Mês -->
          <div class="filters" style="margin-bottom: 1.5rem; display: flex; flex-wrap: wrap; gap: 1rem; align-items: flex-end;">
            <div class="input-group">
              <label>Mês / Ano</label>
              <input type="month" id="extratoFilterMonth" onchange="extrato.load()" class="form-control">
            </div>
          </div>

          <!-- Cards de Resumo UX -->
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1.5rem; margin-bottom: 2rem;">
            <div style="background: var(--bg-surface); border-radius: 12px; padding: 1.25rem; border-left: 4px solid var(--primary);">
              <div style="font-size: 0.85rem; color: var(--text-muted); font-weight: 600; text-transform: uppercase;">Saldo Mensal Fluxo (Herdado)</div>
              <div id="extratoSaldoFluxo" style="font-size: 1.8rem; font-weight: 700; color: var(--primary);">R$ 0,00</div>
            </div>
            <div style="background: var(--bg-surface); border-radius: 12px; padding: 1.25rem; border-left: 4px solid var(--success-color);">
              <div style="font-size: 0.85rem; color: var(--text-muted); font-weight: 600; text-transform: uppercase;">Total Entradas</div>
              <div id="extratoTotalEntradas" style="font-size: 1.8rem; font-weight: 700; color: var(--success-color);">R$ 0,00</div>
            </div>
            <div style="background: var(--bg-surface); border-radius: 12px; padding: 1.25rem; border-left: 4px solid var(--error-color);">
              <div style="font-size: 0.85rem; color: var(--text-muted); font-weight: 600; text-transform: uppercase;">Total Saídas</div>
              <div id="extratoTotalSaidas" style="font-size: 1.8rem; font-weight: 700; color: var(--error-color);">R$ 0,00</div>
            </div>
            <div id="extratoCardSaldoFinal" style="background: var(--bg-surface); border-radius: 12px; padding: 1.25rem; color: white; transition: background 0.3s;">
              <div style="font-size: 0.85rem; opacity: 0.85; font-weight: 600; text-transform: uppercase;">Saldo Final do Mês</div>
              <div id="extratoSaldoFinal" style="font-size: 1.8rem; font-weight: 700;">R$ 0,00</div>
            </div>
          </div>

          <!-- Tabela -->
          <div style="overflow-x: auto;">
            <table id="extratoTable">
              <thead>
                <tr>
                  <th style="text-align: center;">Data</th>
                  <th>Descrição</th>
                  <th style="text-align: center;">Tipo</th>
                  <th style="text-align: right;">Valor</th>
                  <th style="text-align: center;">Ações</th>
                </tr>
              </thead>
              <tbody id="extratoTableBody">
                <tr><td colspan="5" class="text-center text-muted">Carregando...</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
`;

// Insert the view right after fluxoView
html = html.replace(/(<div id="fluxoView" class="view-content hidden">[\s\S]*?<!-- Fim de View: Fluxo Financeiro -->\s*<\/div>\s*<\/div>|<div id="fluxoView" class="view-content hidden">[\s\S]*?<\/table>\s*<\/div>\s*<\/div>\s*<\/div>)/, viewReplacement);

// We should also add the script tag at the end
const scriptTag = `<script src="/js/components/extrato.js?v=${Date.now()}"></script>`;
if (!html.includes('extrato.js')) {
    html = html.replace(/(<script src="\/js\/components\/fluxoData.js.*"><\/script>)/, `$1\n  ${scriptTag}`);
}

fs.writeFileSync('public/index.html', html);
console.log('index.html patched');
