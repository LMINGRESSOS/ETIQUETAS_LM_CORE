const fs = require('fs');

let desJs = fs.readFileSync('js/components/desmontagem.js', 'utf8');

const regex = /let parcialCount = 0;\s*displayData\.forEach\(d => \{/;

const replacement = `let parcialCount = 0;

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

        displayData.forEach(d => {`;

if (regex.test(desJs)) {
    desJs = desJs.replace(regex, replacement);
    fs.writeFileSync('js/components/desmontagem.js', desJs);
    console.log('Successfully sorted history.');
} else {
    console.log('Regex did not match.');
}
