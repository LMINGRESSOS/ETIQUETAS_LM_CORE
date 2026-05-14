const fs = require('fs');

let html = fs.readFileSync('public/index.html', 'utf8');

// The original desmontagemView HTML logic goes from:
// <div id="labelsView" class="view-content hidden"> ... up to <!-- View: Blocagem -->

const startMarker = '<!-- View: Desmontagem -->';
const endMarker = '<!-- View: Blocagem -->';

const startIndex = html.indexOf(startMarker);
const endIndex = html.indexOf(endMarker);

if (startIndex === -1 || endIndex === -1) {
    console.error("Markers not found");
    process.exit(1);
}

const newView = `<!-- View: Desmontagem -->
      <div id="labelsView" class="view-content hidden">
        <div class="card">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem; flex-wrap: wrap; gap: 1rem;">
            <div style="display: flex; align-items: center; gap: 1.5rem; flex-wrap: wrap;">
              <h2 style="margin: 0;">Módulo de Desmontagem</h2>
              <div id="desmontagemActiveHeader" class="hidden" style="display: flex; align-items: center; gap: 1rem; flex-wrap: wrap;">
                <div style="font-size: 0.9rem;">
                  <strong>Evento:</strong> <span id="desmontagemEventName" style="color: var(--primary); font-weight: bold;"></span>
                </div>
                <div style="display: flex; align-items: center; gap: 0.5rem; background: var(--bg-card); padding: 0.2rem 0.5rem; border-radius: 6px; border: 1px solid var(--border-color);">
                  <label for="desmontagemTrocoAvulso" style="margin: 0; font-size: 0.85rem;"><strong>Troco Avulso (R$):</strong></label>
                  <input type="number" id="desmontagemTrocoAvulso" class="form-control" step="0.01" min="0" placeholder="0.00" style="width: 80px; padding: 0.1rem;" oninput="desmontagem.updateTable()">
                </div>
                <div style="font-size: 0.9rem;">
                  <strong style="margin-right: 0.5rem;">Total:</strong> <span id="desmontagemTotalValue" style="font-size: 1.1rem; font-weight: bold; color: var(--success-color);">R$ 0,00</span>
                </div>
              </div>
            </div>
            <button id="btnStartDesmontagem" class="btn btn-primary" onclick="desmontagem.start()">▶ Iniciar Desmontagem</button>
          </div>

          <div id="desmontagemHistoryContainer">
            <div class="filters" style="margin-top: 1rem; margin-bottom: 1rem;">
              <div class="input-group" style="flex: unset; width: auto;">
                <label>Período Rápido</label>
                <select id="desmontagemFilterPreset" onchange="desmontagem.applyPresetFilter()">
                  <option value="todos">Todos</option>
                  <option value="mes">Este Mês</option>
                  <option value="semana" selected>Esta Semana (Qua-Ter)</option>
                </select>
              </div>
              <div class="input-group">
                <label>Data Inicial</label>
                <input type="date" id="desmontagemFilterStartDate" onchange="desmontagem.loadHistory()">
              </div>
              <div class="input-group">
                <label>Data Final</label>
                <input type="date" id="desmontagemFilterEndDate" onchange="desmontagem.loadHistory()">
              </div>
            </div>

            <table id="desmontagemHistoryTable">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Evento</th>
                  <th>Qtd. Etiquetas</th>
                  <th>Troco Avulso</th>
                  <th>Total</th>
                  <th style="text-align: center;">Ações</th>
                </tr>
              </thead>
              <tbody id="desmontagemHistoryTableBody">
                <tr><td colspan="6" class="text-center text-muted">Carregando histórico...</td></tr>
              </tbody>
            </table>
          </div>

          <!-- Área de Desmontagem Ativa (hidden por padrão) -->
          <div id="desmontagemContent" class="hidden" style="display: flex; flex-direction: column; height: 100%;">
            <div style="display: grid; grid-template-columns: 1fr 1.5fr; gap: 1.5rem; flex: 1; min-height: 0; margin-top: 0.5rem;">
              
              <!-- Coluna 1: Subtotais e Scanner -->
              <div class="scanner-container" style="display: flex; flex-direction: column; height: 100%; gap: 0.5rem;">
                
                <!-- Subtotais -->
                <div style="background: var(--bg-surface); border-radius: 8px; border: 1px solid var(--border-color); padding: 0.8rem; flex: 1;">
                  <h4 style="margin-top: 0; margin-bottom: 1rem; color: var(--text-primary); font-size: 1.1rem;">📦 Subtotais Lidos</h4>
                  <div id="desmontagemBoxTotalsContainer" style="display: flex; flex-direction: column; gap: 0.6rem;">
                    <span class="text-muted" style="font-size: 0.85rem;">Os subtotais aparecerão aqui ao ler etiquetas...</span>
                  </div>
                </div>

                <div style="border: 2px dashed var(--primary); border-radius: 8px; background: var(--bg-surface); display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 1rem; text-align: center;">
                  <input type="text" id="desmontagemScannerInput" class="form-control" placeholder="Clique e bipe..." style="width: 100%; text-align: center; font-size: 1.1rem; padding: 0.6rem; border-color: var(--primary); font-weight: bold;" autocomplete="off">
                </div>
                
                <div style="display: flex; gap: 0.5rem;">
                  <button class="btn btn-error" style="flex: 1; padding: 0.6rem; font-size: 0.85rem;" onclick="desmontagem.stop()">🛑 Parar</button>
                  <button class="btn btn-primary" style="flex: 1; padding: 0.6rem; font-size: 0.85rem;" onclick="desmontagem.novaEtiqueta()">🏷️ Nova Manual</button>
                </div>
                <button class="btn btn-success" style="width: 100%; padding: 0.8rem; font-size: 1rem; font-weight: bold;" onclick="desmontagem.save()">✅ Concluir Desmontagem</button>
              </div>

              <!-- Coluna 2: Lista de Etiquetas -->
              <div class="scanned-list-container" style="display: flex; flex-direction: column; height: calc(100vh - 200px);">
                <h3 style="margin-top: 0; margin-bottom: 0.5rem; font-size: 1.1rem;">Etiquetas Desmontadas (<span id="desmontagemCount">0</span>)</h3>
                <div style="flex: 1; overflow-y: auto; overflow-x: auto; border: 1px solid var(--border-color); border-radius: 8px; background: var(--bg-surface);">
                  <table id="desmontagemTable" style="margin: 0; width: 100%; white-space: nowrap;">
                    <thead>
                      <tr style="position: sticky; top: 0; background: var(--bg-card); z-index: 1;">
                        <th style="padding: 0.5rem;">ID / Código</th>
                        <th style="padding: 0.5rem;">Tipo</th>
                        <th style="padding: 0.5rem;">Valor</th>
                        <th style="text-align: center; padding: 0.5rem;">Ação</th>
                      </tr>
                    </thead>
                    <tbody id="desmontagemTableBody">
                      <tr>
                        <td colspan="4" class="text-center text-muted" style="padding: 1rem; white-space: normal;">Nenhuma etiqueta lida ainda.</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          </div>
        </div>
      </div>

      `;

html = html.substring(0, startIndex) + newView + html.substring(endIndex);
fs.writeFileSync('public/index.html', html);
console.log('HTML updated.');
