const fs = require('fs');
const p = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/montagem.js';
let c = fs.readFileSync(p, 'utf8');

c = c.replace(/onclick="montagem.removeLooseChange\((.*?)\)" title="Remover">.*?<\/button>/g, 'onclick="montagem.removeLooseChange($1)" title="Remover">✖</button>');
c = c.replace(/onclick="montagem.removeLabel\((.*?)\)" title="Remover da lista">.*?<\/button>/g, 'onclick="montagem.removeLabel($1)" title="Remover da lista">✖</button>');
c = c.replace(/ðŸâ€ â€ž/g, '📦');

fs.writeFileSync(p, c);
console.log('Fixed');
