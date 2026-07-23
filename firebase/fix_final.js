const fs = require('fs');
let html = fs.readFileSync('public/index.html', 'utf8');

const tabs = `
        <button class="nav-item" data-view="calendario" onclick="app.switchTab('calendario')">
          <span class="nav-icon"><i class="fas fa-calendar-alt"></i></span>
          <span class="nav-item-text">Calendário</span>
        </button>
        <button class="nav-item" data-view="etiqueta" onclick="app.switchTab('etiqueta')">
          <span class="nav-icon"><i class="fas fa-tags"></i></span>
          <span class="nav-item-text">Etiquetas</span>
        </button>
`;

if (!html.includes('data-view="calendario"')) {
  html = html.replace(
    '<button class="nav-item hidden" data-view="users"',
    tabs + '\n        <button class="nav-item hidden" data-view="users"'
  );
}

if (!html.includes('id="calendarioView"')) {
  const dashCalendarioHtml = `
      <!-- Aba Calendário -->
      <div id="calendarioView" class="fade-in view-content" style="display: none;">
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
      
      <!-- Aba Etiqueta -->
      <div id="etiquetaView" class="fade-in view-content" style="display: none;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem;">
          <h2 style="font-size: 1.5rem; color: var(--text-dark); margin: 0;">Consumo de Etiquetas</h2>
        </div>
      </div>
  `;
  html = html.replace('<!-- Nova View: Dashboard (Principal) -->', dashCalendarioHtml + '\n      <!-- Nova View: Dashboard (Principal) -->');
}

if (!html.includes('id="calendarioModal"')) {
  const modalHtml = `
      <!-- Modal Calendário -->
      <div id="calendarioModal" class="modal">
        <div class="modal-content" style="max-width: 600px;">
          <div class="modal-header">
            <h3 id="calendarioModalTitle">Nova Provisão</h3>
            <button class="modal-close" onclick="calendario.closeModal()">&times;</button>
          </div>
          <div class="modal-body">
            <div style="display: flex; gap: 1rem; margin-bottom: 1rem;">
              <div style="flex: 1;">
                <label class="form-label">Data da Provisão *</label>
                <input type="date" id="calendarioModalDate" class="form-control" required>
              </div>
              <div style="flex: 1;">
                <label class="form-label">Data de Saque (opcional)</label>
                <input type="date" id="calendarioModalWithdrawalDate" class="form-control">
              </div>
            </div>
            
            <div style="margin-bottom: 1rem;">
              <label class="form-label">Descrição Breve</label>
              <input type="text" id="calendarioModalDescription" class="form-control" placeholder="Ex: Evento Arena Cataguases">
            </div>

            <div style="margin-bottom: 1rem;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
                <label style="font-weight: 600;">Itens (Tipos e Quantidades)</label>
                <button type="button" class="btn btn-secondary" onclick="calendario.addItemRow()" style="padding: 0.2rem 0.5rem; font-size: 0.8rem;">+ Tipo</button>
              </div>
              <div id="calendarioModalItems"></div>
              <div style="text-align: right; margin-top: 0.5rem; padding: 0.5rem; background: var(--bg-surface); border-radius: 6px;">
                <strong>Total Calculado: <span id="calendarioModalTotal" style="font-size: 1.1rem; color: var(--primary);">R$ 0,00</span></strong>
              </div>
            </div>

            <div style="margin-bottom: 1rem;">
              <label class="form-label">Texto de Solicitação ao Banco</label>
              <textarea id="calendarioModalBankRequestText" class="form-control" rows="4" style="font-family: monospace; font-size: 0.85rem; background-color: #f8f9fa;"></textarea>
            </div>

            <div style="margin-bottom: 1rem;">
              <label class="form-label">Notas / Observações</label>
              <textarea id="calendarioModalNotes" class="form-control" rows="2" placeholder="Notas adicionais (opcional)"></textarea>
            </div>
          </div>
          <div class="modal-footer" style="display: flex; gap: 0.5rem; justify-content: flex-end;">
            <button type="button" class="btn btn-secondary" onclick="calendario.closeModal()">Cancelar</button>
            <button type="button" class="btn btn-secondary" onclick="calendario.copyBankRequest()" id="calendarioBtnCopyBank" style="background-color: #f39c12; color: white; border-color: #e67e22; margin-right: auto;" title="Copiar"><i class="fas fa-copy"></i> Copiar Solicitação</button>
            <button type="button" class="btn btn-primary" onclick="calendario.save()">Salvar</button>
          </div>
        </div>
      </div>
  `;
  html = html.replace('</body>', modalHtml + '\n</body>');
}

if (!html.includes('calendario.js')) {
  html = html.replace('</body>', '  <script src="/js/components/calendario.js?v=207"></script>\n  <script src="/js/components/etiqueta.js?v=207"></script>\n</body>');
}

fs.writeFileSync('public/index.html', html, 'utf8');
