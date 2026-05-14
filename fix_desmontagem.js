const fs = require('fs');
let content = fs.readFileSync('firebase/public/js/components/desmontagem.js', 'utf8');

// 1. Add this.editingOriginalValue
content = content.replace(
    /this\.eventName = d\.event_name;/,
    "this.eventName = d.event_name;\n                this.editingOriginalValue = parseFloat(d.total_value) || 0;"
);

// 2. Fetch fluxoData in save() to get totalMontado
const saveRegex = /const newTotalValue = newLabels\.reduce\(\(sum, l\) => \{\s*return sum \+ dashboard\.getLabelValue\(l\.note_type\);\s*\}, 0\) \+ loose_change;/;

const newValidation = `const newTotalValue = newLabels.reduce((sum, l) => {
                return sum + dashboard.getLabelValue(l.note_type);
            }, 0) + loose_change;

            let totalMontado = 0;
            let totalDesmontadoAnterior = 0;
            try {
                const res = await app.apiRequest('/api/fluxo');
                if (res.ok) {
                    const fluxo = await res.json();
                    const evt = fluxo.find(e => e.event_name && e.event_name.trim().toLowerCase() === this.eventName.trim().toLowerCase());
                    if (evt) {
                        totalMontado = parseFloat(evt.total_montado) || 0;
                        totalDesmontadoAnterior = parseFloat(evt.total_desmontado) || 0;
                    }
                }
            } catch(e) {}

            let projectedFinalTotal = totalDesmontadoAnterior;
            if (this.editingId) {
                projectedFinalTotal = projectedFinalTotal - (this.editingOriginalValue || 0) + newTotalValue;
            } else {
                projectedFinalTotal += newTotalValue;
            }

            let justification = null;
            if (totalMontado > 0 && projectedFinalTotal < totalMontado) {
                justification = prompt(\`ATENÇÃO: O valor total desmontado (R$ \${projectedFinalTotal.toFixed(2)}) é MENOR que o valor montado (R$ \${totalMontado.toFixed(2)}).\\nFalta: R$ \${(totalMontado - projectedFinalTotal).toFixed(2)}\\n\\nPor favor, preencha a justificativa obrigatória para a falta:\`);
                if (!justification || justification.trim() === '') {
                    alert('A justificativa é obrigatória para quebras/faltas de valor. Salvamento cancelado.');
                    const btn = document.querySelector('button[onclick="desmontagem.save()"]');
                    if (btn) {
                        btn.disabled = false;
                        btn.innerHTML = this.editingId ? '💾 Atualizar Desmontagem' : '💾 Salvar Desmontagem';
                    }
                    return;
                }
            }`;

// We need to replace the old negative validation:
const oldValidationRegex = /let justification = null;\s*if \(newTotalValue < 0\) \{[\s\S]*?return;\s*\}\s*\}/;

content = content.replace(saveRegex, newValidation);
content = content.replace(oldValidationRegex, ""); // Remove old block

fs.writeFileSync('firebase/public/js/components/desmontagem.js', content);
console.log("Patched desmontagem.js successfully.");
