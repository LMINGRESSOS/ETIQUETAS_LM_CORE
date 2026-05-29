const fs = require('fs');
const file = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/montagem.js';
let content = fs.readFileSync(file, 'utf8');

// The problematic string is "title=\"Remover\">" followed by some garbage and "</button>"
content = content.replace(/title="Remover">.*?<\/button>/g, 'title="Remover">X</button>');
content = content.replace(/title="Remover da lista">.*?<\/button>/g, 'title="Remover da lista">X</button>');

fs.writeFileSync(file, content);
console.log('Fixed remove buttons in montagem.js');
