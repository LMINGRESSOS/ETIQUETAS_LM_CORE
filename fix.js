const fs = require('fs');
let c = fs.readFileSync('firebase/public/js/components/desmontagem.js', 'utf8');

const corrupted = `            });

        }
        if (this.expandedDisassemblies.has(id)) {`;
        
const corrupted2 = `            });\r\n\r\n        }\r\n        if (this.expandedDisassemblies.has(id)) {`;

const fixed = `            });

            // Adicionar as "pendentes" no array
            const pendingRows = Object.values(groupedAssemblies).map(a => ({
                id: 'pendente_' + a.id,
                is_pending: true,
                event_name: a.event_name,
                created_at: a.created_at,
                created_by_username: a.created_by_username,
                total_value_to_disassemble: a.total_value
            }));

            let finalHistory = [...pendingRows, ...disassemblies];
            finalHistory.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
            
            this.renderHistory(finalHistory);
        } catch (error) {
            console.error('Erro na requisição de histórico:', error);
            this.renderHistory([]);
        }
    },

    renderHistory(history) {
        if (history) this.historyData = history;
        const tbody = document.getElementById('desmontagemHistoryTableBody');
        if (!tbody) return;

        if (this.historyData.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">Nenhuma desmontagem realizada.</td></tr>';
            return;
        }

        const allLabels = dashboard.data || [];
        let html = '';
        this.historyData.forEach(d => {
            let labelIds = [];
            try { labelIds = d.scanned_labels ? JSON.parse(d.scanned_labels) : []; } catch(e) {}
            const labelCount = labelIds.length;
            const isExpanded = this.expandedDisassemblies.has(d.id);

            if (d.is_pending) {
                html += \`
                    <tr style="background-color: rgba(241, 196, 15, 0.15); border-left: 4px solid var(--warning-color); opacity: 0.9;">
                        <td>\${utils.formatDateTime(d.created_at)}</td>
                        <td><strong>\${d.event_name}</strong><br><small class="text-muted">Montado por: \${d.created_by_username || '-'}</small></td>
                        <td colspan="2" class="text-center text-muted">Aguardando Desmontagem...</td>
                        <td style="color: var(--primary); font-weight: bold;">R$ 0,00 <br><small class="text-muted">Meta: \${dashboard.formatCurrency(d.total_value_to_disassemble)}</small></td>
                        <td style="text-align: center; white-space: nowrap;">
                            <button class="btn btn-primary" style="padding: 0.3rem 0.6rem; font-size: 0.85rem;" onclick="event.stopPropagation(); desmontagem.startSpecific('\${d.event_name.replace(/'/g, "\\\\'")}')">▶ Iniciar</button>
                        </td>
                    </tr>
                \`;
                return; // skip the rest of the loop for this item
            }

            html += \`
                <tr style="cursor: pointer; background: linear-gradient(90deg, rgba(46, 204, 113, 0.12) 0%, transparent 100%); border-left: 4px solid var(--success-color);" onclick="desmontagem.toggleDisassemblyExpand(event, \${d.id})">
                    <td>\${utils.formatDateTime(d.created_at)}</td>
                    <td><strong>\${d.event_name}</strong><br><small class="text-muted">Por: \${d.created_by_username || '-'}</small></td>
                    <td>\${labelCount} etiquetas</td>
                    <td>\${dashboard.formatCurrency(d.loose_change || 0)}</td>
                    <td style="color: var(--success-color); font-weight: bold;">\${dashboard.formatCurrency(d.total_value)}</td>
                    <td style="text-align: center; white-space: nowrap;">
                        <button class="btn btn-secondary" style="padding: 0.3rem; margin-right: 0.25rem;" onclick="event.stopPropagation(); desmontagem.editDisassembly(\${d.id})" title="Editar Desmontagem">✏️</button>
                        <button class="btn btn-error" style="padding: 0.3rem;" onclick="event.stopPropagation(); desmontagem.deleteDisassembly(\${d.id})" title="Excluir Desmontagem">🗑️</button>
                    </td>
                </tr>
            \`;

            if (isExpanded) {
                const labelDataArray = d.scanned_labels_data || [];
                const allItems = this._buildLabelList(labelIds, labelDataArray, allLabels);

                const typeSummaryHtml = this._renderTypeSummary(allItems);
                if (typeSummaryHtml) {
                    html += \`
                        <tr class="row-sub-item" style="background-color: var(--bg-surface);">
                            <td colspan="6" style="padding: 0.5rem 1rem;">
                                <div style="margin-bottom:0.3rem;"><strong style="font-size:0.85rem; color:var(--text-muted);">Quantidade por Tipo:</strong></div>
                                \${typeSummaryHtml}
                            </td>
                        </tr>
                    \`;
                }

                if (labelCount > 0) {
                    allItems.forEach(item => {
                        html += \`
                            <tr class="row-sub-item" style="background-color: var(--bg-secondary);">
                                <td colspan="2"><span style="display:inline-block; width: 1.5rem; text-align: right; margin-right: 0.5rem; color: var(--text-muted);">↳</span><strong>#\${item.actualId}</strong> <small class="text-muted">(\${item.code === '-' ? '-' : item.code}) <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="cursor: pointer; margin-left: 4px; color: var(--primary); vertical-align: middle;" onclick="app.copyToClipboard('\${item.code}')" title="Copiar código"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></small></td>
                                <td><strong>\${item.noteType}</strong></td>
                                <td></td> <!-- Coluna Troco Avulso fica vazia -->
                                <td style="color: var(--text-muted);">\${dashboard.formatCurrency(item.valor)}</td>
                                <td></td> <!-- Coluna Ações fica vazia -->
                            </tr>
                        \`;
                    });
                }
            }
        });
        tbody.innerHTML = html;
    },

    toggleDisassemblyExpand(event, id) {
        if (event.target.tagName.toLowerCase() === 'button' || event.target.closest('button')) {
            return;
        }
        if (this.expandedDisassemblies.has(id)) {`;

let r = c;

// Fix both types of line endings
if (r.includes(corrupted)) {
    r = r.replace(corrupted, fixed);
} else if (r.includes(corrupted2)) {
    r = r.replace(corrupted2, fixed);
} else {
    // fuzzy match if possible
    let r_stripped = r.replace(/\r\n/g, '\\n').replace(/\n/g, '\\n');
    let corr_stripped = corrupted.replace(/\r\n/g, '\\n').replace(/\n/g, '\\n');
    
    // just use a more targeted replace
    const regex = /\}\);\s*\}\s*if\s*\(this\.expandedDisassemblies\.has\(id\)\)\s*\{/;
    if (regex.test(r)) {
        r = r.replace(regex, fixed);
    } else {
        console.log("Not found in any format!");
    }
}

if (r !== c) {
    fs.writeFileSync('firebase/public/js/components/desmontagem.js', r);
    console.log("REPLACED SUCCESSFULLY!");
} else {
    console.log("NO CHANGES MADE");
}
