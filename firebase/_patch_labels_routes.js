const fs = require('fs');
const file = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/functions/routes/labels.routes.js';
let content = fs.readFileSync(file, 'utf8');

const targetStr = "if (req.user.role !== 'master' && originalLabel.created_by !== req.user.id) { return res.status(403).json({ error: 'Você só pode editar etiquetas que você mesmo criou.' }); }";

if (content.includes(targetStr)) {
    content = content.replace(targetStr, "// permissão removida para permitir edição de status por qualquer usuário");
    fs.writeFileSync(file, content);
    console.log('Removed permission check in labels.routes.js');
} else {
    console.log('targetStr not found');
}
