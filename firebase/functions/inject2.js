const fs = require('fs');
const filepath = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/functions/routes/fluxo.routes.js';
let content = fs.readFileSync(filepath, 'utf8');

const code = `
// TEMP DEBUG ROUTE 2
router.get('/debug_arraia_dis_get', async (req, res) => {
    try {
        const disassemblies = await db.all("SELECT * FROM disassemblies");
        const a = disassemblies.filter(x => x.event_name && x.event_name.toLowerCase().includes('arraia'));
        res.json({ disassemblies: a });
    } catch(e) {
        res.status(500).json({error: e.message});
    }
});
`;

content = content.replace('router.use(authService.authMiddleware.bind(authService));', code + '\nrouter.use(authService.authMiddleware.bind(authService));');
fs.writeFileSync(filepath, content);
console.log('Injected');
