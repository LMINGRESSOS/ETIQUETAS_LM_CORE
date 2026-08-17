const fs = require('fs');
const filepath = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/functions/routes/fluxo.routes.js';
let content = fs.readFileSync(filepath, 'utf8');

const code = `
// TEMP DEBUG ROUTE
router.get('/debug_arraia_get', async (req, res) => {
    try {
        const assemblies = await db.all("SELECT * FROM assemblies");
        const a = assemblies.filter(x => x.event_name && x.event_name.toLowerCase().includes('arraia'));
        res.json({ assemblies: a });
    } catch(e) {
        res.status(500).json({error: e.message});
    }
});
`;

content = content.replace('router.use(authService.authMiddleware.bind(authService));', code + '\nrouter.use(authService.authMiddleware.bind(authService));');
fs.writeFileSync(filepath, content);
console.log('Injected');
