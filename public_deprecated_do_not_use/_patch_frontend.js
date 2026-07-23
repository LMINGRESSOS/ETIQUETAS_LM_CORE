const fs = require('fs');

const indexHtmlPath = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/index.html';
let indexContent = fs.readFileSync(indexHtmlPath, 'utf8');

const modalHtml = `
  <!-- Modal de Histórico da Etiqueta -->
  <div class="modal" id="labelHistoryModal">
    <div class="modal-content" style="max-width: 600px; width: 95%;">
      <div class="modal-header">
        <h2 id="labelHistoryModalTitle">Histórico da Etiqueta</h2>
        <button class="close-btn" onclick="document.getElementById('labelHistoryModal').classList.remove('active')">&times;</button>
      </div>
      <div class="modal-body" style="max-height: 400px; overflow-y: auto;">
        <table class="table" style="font-size: 0.9rem;">
          <thead>
            <tr>
              <th>Data/Hora</th>
              <th>Usuário</th>
              <th>Ação</th>
              <th>Detalhes</th>
            </tr>
          </thead>
          <tbody id="labelHistoryTableBody">
            <!-- Renderizado via JS -->
          </tbody>
        </table>
      </div>
    </div>
  </div>
`;

if (!indexContent.includes('id="labelHistoryModal"')) {
    indexContent = indexContent.replace('<!-- Overlay para Loading Global -->', modalHtml + '\n  <!-- Overlay para Loading Global -->');
    fs.writeFileSync(indexHtmlPath, indexContent);
    console.log('index.html updated with labelHistoryModal');
}

const etiquetaJsPath = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/etiqueta.js';
let etiquetaContent = fs.readFileSync(etiquetaJsPath, 'utf8');

// Add viewHistory function to etiquetaModule
const viewHistoryFunc = `
    async viewHistory(id) {
        try {
            const response = await app.apiRequest(\`/api/labels/\${id}/history\`);
            if (response.ok) {
                const logs = await response.json();
                const tbody = document.getElementById('labelHistoryTableBody');
                document.getElementById('labelHistoryModalTitle').textContent = \`Histórico da Etiqueta #\${id}\`;
                
                if (logs.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="4" class="text-center">Nenhum histórico encontrado</td></tr>';
                } else {
                    tbody.innerHTML = logs.map(log => {
                        let actionBadge = log.action;
                        if (log.action === 'create') actionBadge = '<span class="badge badge-success">Criação</span>';
                        if (log.action === 'update') actionBadge = '<span class="badge badge-info">Edição</span>';
                        if (log.action === 'delete') actionBadge = '<span class="badge badge-error">Exclusão</span>';
                        if (log.action === 'recreate') actionBadge = '<span class="badge badge-warning">Reciclagem</span>';
                        
                        let details = '-';
                        if (log.changes) {
                            try {
                                const ch = JSON.parse(log.changes);
                                if (ch.reason === 'Reciclagem automática') {
                                    details = \`<strong>\${ch.reason}</strong><br>Evento Antigo: \${ch.old_event}<br>Novo Evento: \${ch.new_event}\`;
                                } else if (ch.reason) {
                                    details = ch.reason;
                                } else {
                                    details = 'Atualização de campos';
                                }
                            } catch (e) {
                                details = log.changes;
                            }
                        }

                        return \`
                        <tr>
                            <td>\${utils.formatDateTime(log.timestamp)}</td>
                            <td>\${log.username}</td>
                            <td>\${actionBadge}</td>
                            <td>\${details}</td>
                        </tr>\`;
                    }).join('');
                }
                
                document.getElementById('labelHistoryModal').classList.add('active');
            } else {
                alert('Erro ao buscar histórico');
            }
        } catch (error) {
            console.error('Erro ao buscar historico:', error);
            alert('Erro de conexão ao buscar histórico');
        }
    },
`;

if (!etiquetaContent.includes('async viewHistory(')) {
    etiquetaContent = etiquetaContent.replace('openCreateModal() {', viewHistoryFunc + '\n    openCreateModal() {');
}

// Add the button to renderGroupRow and renderSingleRow
const buttonHtml = `
            <button class="btn btn-warning" style="padding: 0.4rem; display: inline-flex; align-items: center; justify-content: center;" onclick="etiquetaModule.viewHistory(\${label.id})" title="Ver Histórico">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline>
              </svg>
            </button>`;

if (!etiquetaContent.includes('etiquetaModule.viewHistory(${label.id})')) {
    etiquetaContent = etiquetaContent.replace(
        '<button class="btn btn-secondary" style="padding: 0.4rem; display: inline-flex; align-items: center; justify-content: center;" onclick="labelEditor.openModal(${label.id})" title="Editar">',
        buttonHtml + '\n            <button class="btn btn-secondary" style="padding: 0.4rem; display: inline-flex; align-items: center; justify-content: center;" onclick="labelEditor.openModal(${label.id})" title="Editar">'
    );
}

fs.writeFileSync(etiquetaJsPath, etiquetaContent);
console.log('etiqueta.js patched successfully.');
