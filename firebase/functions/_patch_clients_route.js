const fs = require('fs');
const path = 'routes/assemblies.routes.js';
let c = fs.readFileSync(path, 'utf8');

const routeCode = `
router.get('/fixclients', async (req, res) => {
    try {
        const snapshot = await db.db.collection('assemblies').get();
        let updated = 0;
        const batch = db.db.batch();
        
        for (const doc of snapshot.docs) {
            const data = doc.data();
            if (data.client_id !== undefined && data.client_id !== null) {
                if (typeof data.client_id === 'number') {
                    batch.update(doc.ref, { client_id: String(data.client_id) });
                    updated++;
                }
            }
        }
        
        if (updated > 0) {
            await batch.commit();
        }
        
        res.json({ message: 'Fixed assemblies', updated });
    } catch(e) {
        res.status(500).json({ error: e.message });
    }
});
`;

c = c.replace('router.use(authService.authMiddleware.bind(authService));', routeCode + '\nrouter.use(authService.authMiddleware.bind(authService));');

fs.writeFileSync(path, c);
console.log('Added /fixclients route to assemblies.routes.js');
