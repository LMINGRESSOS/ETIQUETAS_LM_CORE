const fs = require('fs');
const path = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/functions/routes/labels.routes.js';
let content = fs.readFileSync(path, 'utf8');

// 1. Insert the history route BEFORE the /:id route
const historyRoute = `
// Buscar historico de utilizacao da etiqueta
router.get('/:id/history', async (req, res) => {
    try {
        const { id } = req.params;
        const logs = await db.all(
            \`SELECT a.*, u.username 
             FROM audit_logs a 
             JOIN users u ON a.user_id = u.id 
             WHERE a.entity_type = 'label' AND a.entity_id = ?
             ORDER BY a.timestamp DESC\`,
            [id]
        );
        res.json(logs);
    } catch (error) {
        console.error('Erro ao buscar historico da etiqueta:', error);
        res.status(500).json({ error: 'Erro interno ao buscar historico' });
    }
});
`;

if (!content.includes('/:id/history')) {
    content = content.replace("router.get('/:id', async (req, res) => {", historyRoute + "\nrouter.get('/:id', async (req, res) => {");
}

// 2. Enhance the recycle check query
content = content.replace(
    "const check = await db.get('SELECT id, status FROM labels WHERE id = ? AND status = ?', [labelId, 'consumida']);",
    "const check = await db.get('SELECT id, status, event_name FROM labels WHERE id = ? AND status = ?', [labelId, 'consumida']);"
);

// 3. Enhance the recreate log
content = content.replace(
    "JSON.stringify({ reason: 'Reciclagem automatica de etiqueta consumida', note_type })",
    "JSON.stringify({ reason: 'Reciclagem automática', note_type, old_event: check.event_name || 'Sem evento', new_event: event_name || 'Sem evento' })"
);

fs.writeFileSync(path, content);
console.log('Backend history logic patched successfully.');
