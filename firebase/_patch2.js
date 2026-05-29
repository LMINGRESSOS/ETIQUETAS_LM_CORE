const fs = require('fs');
const file = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/functions/routes/labels.routes.js';
let content = fs.readFileSync(file, 'utf8');

const fixRoute = `
router.get('/fix-null', async (req, res) => {
    try {
        const result = await db.run("UPDATE labels SET status = 'aguardando' WHERE status IS NULL");
        res.json({ message: 'Fix completo', updated: result.changes });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});
`;

content = content.replace('router.use(authService.authenticateToken);', fixRoute + '\nrouter.use(authService.authenticateToken);');
fs.writeFileSync(file, content);
console.log('Done');
