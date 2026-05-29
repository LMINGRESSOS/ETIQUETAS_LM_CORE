const fs = require('fs');

// 1. Fix index.html — bump ALL JS/CSS cache versions to v=200
let p = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/index.html';
let c = fs.readFileSync(p, 'utf8');
c = c.replace(/\?v=\d+/g, '?v=200');
fs.writeFileSync(p, c);
console.log('index.html: all cache versions bumped to v=200');

// 2. Fix labels.routes.js — store old_code in recreate audit log
p = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/functions/routes/labels.routes.js';
c = fs.readFileSync(p, 'utf8');

// Update the recreate audit log to include the old code
c = c.replace(
    `[req.user.id, 'recreate', 'label', labelId, JSON.stringify({ reason: 'Reciclagem automática', note_type, old_event: check.event_name || 'Sem evento', new_event: event_name || 'Sem evento' })]`,
    `[req.user.id, 'recreate', 'label', labelId, JSON.stringify({ reason: 'Reciclagem automática', note_type, old_code: check.code || '', old_event: check.event_name || 'Sem evento', new_code: finalCode, new_event: event_name || 'Sem evento' })]`
);

// Now update the history route to return code history, not raw audit logs
const oldHistoryRoute = `// Buscar historico de utilizacao da etiqueta
router.get('/:id/history', async (req, res) => {
    try {
        const { id } = req.params;
        const logs = await db.all(
            \`SELECT a.*, u.username 
             FROM audit_logs a 
             JOIN users u ON a.user_id = u.id 
             WHERE a.entity_type = 'label' AND a.entity_id = ?
             ORDER BY a.timestamp DESC\`,
            [Number(id)]
        );
        res.json(logs);
    } catch (error) {
        console.error('Erro ao buscar historico da etiqueta:', error);
        res.status(500).json({ error: 'Erro interno ao buscar historico' });
    }
});`;

const newHistoryRoute = `// Buscar historico de codigos da etiqueta
router.get('/:id/history', async (req, res) => {
    try {
        const { id } = req.params;
        const labelId = Number(id);
        
        // Buscar a etiqueta atual
        const label = await db.get(
            'SELECT l.code, l.generation_datetime, l.created_by, u.username FROM labels l JOIN users u ON l.created_by = u.id WHERE l.id = ?',
            [labelId]
        );
        
        // Buscar logs de auditoria para extrair codigos antigos
        const logs = await db.all(
            \`SELECT a.changes, a.timestamp, a.action, u.username 
             FROM audit_logs a 
             JOIN users u ON a.user_id = u.id 
             WHERE a.entity_type = 'label' AND a.entity_id = ?
             ORDER BY a.timestamp DESC\`,
            [labelId]
        );
        
        const codeHistory = [];
        
        // Codigo atual
        if (label) {
            codeHistory.push({
                code: label.code || '-',
                date: label.generation_datetime,
                username: label.username,
                current: true
            });
        }
        
        // Codigos antigos extraidos dos logs de reciclagem
        logs.forEach(log => {
            if (log.action === 'recreate' && log.changes) {
                try {
                    const ch = JSON.parse(log.changes);
                    if (ch.old_code) {
                        codeHistory.push({
                            code: ch.old_code,
                            date: log.timestamp,
                            username: log.username,
                            current: false
                        });
                    }
                } catch(e) {}
            } else if (log.action === 'create') {
                // Log de criação original — extrair o código se tiver no changes
                try {
                    const ch = JSON.parse(log.changes || '{}');
                    if (ch.code) {
                        codeHistory.push({
                            code: ch.code,
                            date: log.timestamp,
                            username: log.username,
                            current: false
                        });
                    }
                } catch(e) {}
            }
        });
        
        res.json(codeHistory);
    } catch (error) {
        console.error('Erro ao buscar historico da etiqueta:', error);
        res.status(500).json({ error: 'Erro interno ao buscar historico' });
    }
});`;

c = c.replace(oldHistoryRoute, newHistoryRoute);
fs.writeFileSync(p, c);
console.log('labels.routes.js: history route updated + old_code in audit logs');

// 3. Fix etiqueta.js — update viewHistory to show simple code/date/user format
p = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/etiqueta.js';
c = fs.readFileSync(p, 'utf8');

const oldViewHistory = `    async viewHistory(id) {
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
    },`;

const newViewHistory = `    async viewHistory(id) {
        try {
            const response = await app.apiRequest(\`/api/labels/\${id}/history\`);
            if (response.ok) {
                const codes = await response.json();
                const tbody = document.getElementById('labelHistoryTableBody');
                document.getElementById('labelHistoryModalTitle').textContent = \`Histórico da Etiqueta #\${id}\`;
                
                if (codes.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="3" class="text-center">Nenhum histórico encontrado</td></tr>';
                } else {
                    tbody.innerHTML = codes.map(entry => {
                        const badge = entry.current 
                            ? '<span class="badge badge-success" style="margin-left: 0.5rem; font-size: 0.7rem;">Atual</span>' 
                            : '<span class="badge badge-error" style="margin-left: 0.5rem; font-size: 0.7rem;">Antigo</span>';
                        return \`
                        <tr style="\${entry.current ? 'background: rgba(46,204,113,0.1);' : ''}">
                            <td style="word-break: break-all;"><code>\${entry.code}</code>\${badge}</td>
                            <td>\${utils.formatDateTime(entry.date)}</td>
                            <td>\${entry.username}</td>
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
    },`;

c = c.replace(oldViewHistory, newViewHistory);
fs.writeFileSync(p, c);
console.log('etiqueta.js: viewHistory simplified to code/date/user');

// 4. Fix index.html — update label history modal table headers
p = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/index.html';
c = fs.readFileSync(p, 'utf8');

c = c.replace(
    `<th style="text-align: left; padding: 0.5rem; border-bottom: 1px solid var(--border-color);">Data/Hora</th>
              <th style="text-align: left; padding: 0.5rem; border-bottom: 1px solid var(--border-color);">Usuário</th>
              <th style="text-align: center; padding: 0.5rem; border-bottom: 1px solid var(--border-color);">Ação</th>
              <th style="text-align: left; padding: 0.5rem; border-bottom: 1px solid var(--border-color);">Detalhes</th>`,
    `<th style="text-align: left; padding: 0.5rem; border-bottom: 1px solid var(--border-color);">Código</th>
              <th style="text-align: left; padding: 0.5rem; border-bottom: 1px solid var(--border-color);">Data</th>
              <th style="text-align: left; padding: 0.5rem; border-bottom: 1px solid var(--border-color);">Usuário</th>`
);

// Also update the colspan in the loading placeholder
c = c.replace(
    `<tr><td colspan="4" class="text-center text-muted">Carregando...</td></tr>`,
    `<tr><td colspan="3" class="text-center text-muted">Carregando...</td></tr>`
);

fs.writeFileSync(p, c);
console.log('index.html: label history modal headers updated');

console.log('\nAll fixes applied!');
