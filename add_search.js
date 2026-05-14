const fs = require('fs');

// Add search fields to montagem and desmontagem filters in index.html
let html = fs.readFileSync('firebase/public/index.html', 'utf8');

// 1. Add search field to MONTAGEM filters (after the date filter closing div, before </div> of filters)
const montagemFilterEnd = `<input type="date" id="montagemFilterEndDate" onchange="montagem.loadAssemblies()">
              </div>
            </div>`;
const montagemFilterEndNew = `<input type="date" id="montagemFilterEndDate" onchange="montagem.loadAssemblies()">
              </div>
              <div class="input-group" style="flex: 1; min-width: 200px;">
                <label>Pesquisar Evento</label>
                <input type="text" id="montagemSearchEvent" class="form-control" placeholder="🔍 Nome do evento..." oninput="montagem.renderAssemblies()" style="padding: 0.4rem 0.6rem; font-size: 0.85rem;">
              </div>
            </div>`;
html = html.replace(montagemFilterEnd, montagemFilterEndNew);

// 2. Add search field to DESMONTAGEM filters
const desmontagemFilterEnd = `<input type="date" id="desmontagemFilterEndDate" onchange="desmontagem.loadHistory()">
              </div>
            </div>`;
const desmontagemFilterEndNew = `<input type="date" id="desmontagemFilterEndDate" onchange="desmontagem.loadHistory()">
              </div>
              <div class="input-group" style="flex: 1; min-width: 200px;">
                <label>Pesquisar Evento</label>
                <input type="text" id="desmontagemSearchEvent" class="form-control" placeholder="🔍 Nome do evento..." oninput="desmontagem.renderHistory()" style="padding: 0.4rem 0.6rem; font-size: 0.85rem;">
              </div>
            </div>`;
html = html.replace(desmontagemFilterEnd, desmontagemFilterEndNew);

fs.writeFileSync('firebase/public/index.html', html, 'utf8');
console.log('Search fields added to index.html');

// 3. Add search filtering to montagem.js renderAssemblies
let montagem = fs.readFileSync('firebase/public/js/components/montagem.js', 'utf8');

// Add search filter at the start of renderAssemblies
const renderStart = `renderAssemblies() {
        const tbody = document.getElementById('montagemHistoryTableBody');
        if (!this.historyData || this.historyData.length === 0) {
            tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted">Nenhuma montagem encontrada.</td></tr>';
            return;
        }

        let html = '';
        const allLabels = dashboard.data || [];

        let aguardandoCount = 0;
        let montadosCount = 0;

        this.historyData.forEach(a => {`;

const renderStartNew = `renderAssemblies() {
        const tbody = document.getElementById('montagemHistoryTableBody');
        if (!this.historyData || this.historyData.length === 0) {
            tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted">Nenhuma montagem encontrada.</td></tr>';
            return;
        }

        // Filtrar por pesquisa de evento
        const searchInput = document.getElementById('montagemSearchEvent');
        const searchTerm = searchInput ? searchInput.value.toLowerCase().trim() : '';
        const filteredData = searchTerm 
            ? this.historyData.filter(a => (a.event_name || '').toLowerCase().includes(searchTerm) || (a.client_name || '').toLowerCase().includes(searchTerm))
            : this.historyData;

        if (filteredData.length === 0) {
            tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted">Nenhuma montagem encontrada para a pesquisa.</td></tr>';
            return;
        }

        let html = '';
        const allLabels = dashboard.data || [];

        let aguardandoCount = 0;
        let montadosCount = 0;

        filteredData.forEach(a => {`;

montagem = montagem.replace(renderStart, renderStartNew);

fs.writeFileSync('firebase/public/js/components/montagem.js', montagem, 'utf8');
console.log('Search filter added to montagem.js');

// 4. Add search filtering to desmontagem.js
let desmontagem = fs.readFileSync('firebase/public/js/components/desmontagem.js', 'utf8');

// Find the renderHistory function and check its structure
const renderHistIdx = desmontagem.indexOf('renderHistory(');
if (renderHistIdx >= 0) {
    console.log('Found renderHistory at index ' + renderHistIdx);
    console.log('Context: ' + desmontagem.substring(renderHistIdx, renderHistIdx + 200));
} else {
    console.log('renderHistory not found - checking alternative names...');
    // Check for renderAssemblies or similar
    const loadHistIdx = desmontagem.indexOf('loadHistory');
    console.log('loadHistory at index ' + loadHistIdx);
}

console.log('Done!');
