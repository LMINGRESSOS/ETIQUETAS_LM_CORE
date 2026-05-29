const fs = require('fs');

// 1. Add GET /:id/history to labels.routes.js
let labelsRoutesFile = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/functions/routes/labels.routes.js';
let lrContent = fs.readFileSync(labelsRoutesFile, 'utf8');
if (!lrContent.includes('/history')) {
    const historyRoute = `
// Histórico da etiqueta
router.get('/:id/history', async (req, res) => {
    try {
        const labelId = req.params.id;
        const logs = await db.all(
            "SELECT a.*, u.username FROM audit_logs a JOIN users u ON a.user_id = u.id WHERE a.entity_type = 'label' AND a.entity_id = ? ORDER BY a.timestamp DESC",
            [labelId]
        );
        res.json(logs);
    } catch (error) {
        console.error('Erro ao buscar histórico da etiqueta:', error);
        res.status(500).json({ error: 'Erro ao buscar histórico' });
    }
});
`;
    lrContent = lrContent.replace('module.exports = router;', historyRoute + '\nmodule.exports = router;');
    fs.writeFileSync(labelsRoutesFile, lrContent);
    console.log('Patched labels.routes.js');
}

// 2. Add history modal to index.html
let indexFile = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/index.html';
let iContent = fs.readFileSync(indexFile, 'utf8');
if (!iContent.includes('etq-historyModal')) {
    const modalHtml = `
  <!-- Modal: Histórico da Etiqueta -->
  <div id="etq-historyModal" class="modal hidden">
    <div class="modal-content" style="max-width: 600px; max-height: 80vh; display: flex; flex-direction: column;">
      <div class="modal-header">
        <h2 id="etq-historyModalTitle">Histórico da Etiqueta</h2>
        <button class="close-btn" onclick="etiquetaModule.closeHistoryModal()">&times;</button>
      </div>
      <div id="etq-historyContent" style="overflow-y: auto; flex: 1; padding: 1rem 0;">
        <p class="text-center text-muted">Carregando...</p>
      </div>
      <div style="margin-top: 1rem;">
        <button class="btn btn-secondary" style="width: 100%;" onclick="etiquetaModule.closeHistoryModal()">Fechar</button>
      </div>
    </div>
  </div>
`;
    iContent = iContent.replace('<!-- Modal: Justificativa de Exclusão (Etiqueta) -->', modalHtml + '\n  <!-- Modal: Justificativa de Exclusão (Etiqueta) -->');
    fs.writeFileSync(indexFile, iContent);
    console.log('Patched index.html with history modal');
}

// 3. Add history button to etiqueta.js renderSingleRow
let etiquetaFile = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/etiqueta.js';
let eContent = fs.readFileSync(etiquetaFile, 'utf8');

if (!eContent.includes('viewHistory(')) {
    const historyBtn = `
            <button class="btn btn-secondary" style="padding: 0.4rem; display: inline-flex; align-items: center; justify-content: center; margin-right: 0.25rem;" onclick="etiquetaModule.viewHistory(\${label.id})" title="Histórico">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"></circle>
                <polyline points="12 6 12 12 16 14"></polyline>
              </svg>
            </button>
    `;
    eContent = eContent.replace(/(<button[^>]+onclick="labelEditor\.openEdit\(\$\{label\.id\}\)"[^>]*>)/g, historyBtn + '$1');
    
    // Also add viewHistory and closeHistoryModal methods
    const methods = `
    async viewHistory(id) {
        const modal = document.getElementById('etq-historyModal');
        const title = document.getElementById('etq-historyModalTitle');
        const content = document.getElementById('etq-historyContent');
        
        title.textContent = 'Histórico da Etiqueta #' + id;
        content.innerHTML = '<p class="text-center text-muted">Carregando...</p>';
        modal.classList.remove('hidden');
        
        try {
            const response = await app.apiRequest('/api/labels/' + id + '/history');
            if (!response.ok) throw new Error('Erro ao carregar');
            const logs = await response.json();
            
            if (logs.length === 0) {
                content.innerHTML = '<p class="text-center text-muted">Nenhum histórico encontrado.</p>';
                return;
            }
            
            let html = '<ul style="list-style:none; padding:0; margin:0; font-size: 0.9rem;">';
            logs.forEach(log => {
                const date = new Date(log.timestamp).toLocaleString('pt-BR');
                let changeText = log.action === 'create' ? 'Criou a etiqueta' : 
                               log.action === 'update' ? 'Editou a etiqueta' : 
                               log.action === 'delete' ? 'Excluiu a etiqueta' : 
                               log.action === 'restore' ? 'Restaurou a etiqueta' : 
                               log.action === 'print' ? 'Imprimiu a etiqueta' : log.action;
                
                let details = '';
                try {
                    if (log.changes) {
                        const changes = JSON.parse(log.changes);
                        if (log.action === 'delete') {
                            details = \`<br><span style="color:var(--error-color);">Motivo: \${changes.reason}</span>\`;
                        } else if (log.action === 'update') {
                            const updates = [];
                            if (changes.status) updates.push(\`Status: \${changes.status.to}\`);
                            if (changes.note_type) updates.push(\`Tipo: \${changes.note_type.to}\`);
                            if (changes.barcode_data) updates.push(\`Código: \${changes.barcode_data.to}\`);
                            if (changes.event_name) updates.push(\`Evento: \${changes.event_name.to}\`);
                            if (updates.length > 0) details = \`<br><span style="color:var(--primary); font-size: 0.85rem;">Alterado: \${updates.join(', ')}</span>\`;
                        }
                    }
                } catch(e) {}
                
                html += \`<li style="padding: 0.8rem; border-bottom: 1px solid var(--border-color); background: var(--bg-surface); margin-bottom: 0.5rem; border-radius: 4px;">
                    <div style="display: flex; justify-content: space-between; margin-bottom: 0.3rem;">
                        <strong>👤 \${log.username}</strong>
                        <span style="color: var(--text-muted); font-size: 0.8rem;">\${date}</span>
                    </div>
                    <div>\${changeText}\${details}</div>
                </li>\`;
            });
            html += '</ul>';
            content.innerHTML = html;
            
        } catch (error) {
            content.innerHTML = '<p class="text-center" style="color:var(--error-color);">Erro ao carregar histórico.</p>';
        }
    },
    
    closeHistoryModal() {
        document.getElementById('etq-historyModal').classList.add('hidden');
    },
    `;
    
    eContent = eContent.replace('applyFilters() {', methods + '\n    applyFilters() {');
    fs.writeFileSync(etiquetaFile, eContent);
    console.log('Patched etiqueta.js with history button and logic');
}
