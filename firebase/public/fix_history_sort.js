const fs = require('fs');

let desJs = fs.readFileSync('js/components/desmontagem.js', 'utf8');

const regexToReplace = /if \(displayData\.length === 0\) \{\s*tbody\.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Nenhuma desmontagem encontrada\.<\/td><\/tr>';\s*return;\s*\}\s*const statusBadge = '<span style="color: var\(--warning-color\); font-weight: 600;">⏳ Aguardando Desmontagem<\/span>';/g;

const replacement = `if (displayData.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Nenhuma desmontagem encontrada.</td></tr>';
            return;
        }

        const allLabels = dashboard.data || [];
        let html = '';

        let desmontadosCount = 0;
        let aguardandoCount = 0;
        let parcialCount = 0;

        // Ordenar por Status: 1. Aguardando, 2. Parcial, 3. Desmontado
        displayData.sort((a, b) => {
            const getStatusRank = (item) => {
                if (item.is_pending) return 1;
                const isTotal = item.is_total == 1 || (item.justification && item.justification.trim() !== '');
                if (!isTotal) return 2;
                return 3;
            };
            
            const rankA = getStatusRank(a);
            const rankB = getStatusRank(b);
            
            if (rankA !== rankB) return rankA - rankB;
            
            // Se tiverem o mesmo status, ordena por data decrescente
            return new Date(b.created_at || 0) - new Date(a.created_at || 0);
        });

        displayData.forEach(d => {
            let labelIds = [];
            try { labelIds = d.scanned_labels ? JSON.parse(d.scanned_labels) : []; } catch(e) {}
            const labelCount = labelIds.length;
            const isExpanded = this.expandedDisassemblies.has(d.id);
            const statusBadge = '<span style="color: var(--warning-color); font-weight: 600;">⏳ Aguardando Desmontagem</span>';`;

if (regexToReplace.test(desJs)) {
    desJs = desJs.replace(regexToReplace, replacement);
    fs.writeFileSync('js/components/desmontagem.js', desJs);
    console.log('Fixed renderHistory with sorting.');
} else {
    console.log('Regex did not match.');
}
