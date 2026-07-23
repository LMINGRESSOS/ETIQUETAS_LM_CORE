const fs = require('fs');
let html = fs.readFileSync('public/index.html', 'utf8');

if (!html.includes('id="calendarioView"')) {
  const dashCalendarioHtml = `
      <!-- Aba Calendario -->
      <div id="calendarioView" class="fade-in view-content hidden">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem;">
          <h2 style="font-size: 1.5rem; color: var(--text-dark); margin: 0;">Calendário de Provisões</h2>
          <button class="btn btn-primary" onclick="calendario.openCreateModal()" style="white-space: nowrap;">+ Nova Provisão</button>
        </div>

        <div class="card" style="margin-bottom: 1.5rem;">
          <div style="display: flex; gap: 1rem; flex-wrap: wrap; align-items: flex-end;">
            <div style="flex: 1; min-width: 200px;">
              <label class="form-label">Mês/Ano</label>
              <input type="month" id="calendarioFiltroMes" class="form-control" onchange="calendario.loadData()">
            </div>
            <div style="flex: 1; min-width: 200px;">
              <label class="form-label">Status</label>
              <select id="calendarioFiltroStatus" class="form-control" onchange="calendario.loadData()">
                <option value="todos">Todos</option>
                <option value="pendente" selected>Pendentes</option>
                <option value="provisionado">Provisionados</option>
                <option value="sacado">Sacados</option>
              </select>
            </div>
            <div>
              <button class="btn btn-secondary" onclick="calendario.loadData()" title="Atualizar"><i class="fas fa-sync-alt"></i></button>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="table-responsive">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Saque</th>
                  <th>Descrição / Itens</th>
                  <th>Status</th>
                  <th>Criado por</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody id="calendarioTableBody">
                <tr><td colspan="6" style="text-align:center; padding: 2rem;">Carregando...</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
  `;
  
  html = html.replace('<!-- Nova View: Dashboard (Principal) -->', dashCalendarioHtml + '\n      <!-- Nova View: Dashboard (Principal) -->');
  fs.writeFileSync('public/index.html', html, 'utf8');
  console.log('calendarioView added');
} else {
  console.log('calendarioView already exists');
}
