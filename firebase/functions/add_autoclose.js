const fs = require('fs');

let c = fs.readFileSync('routes/disassemblies.routes.js', 'utf8');

const newRoute = `
// Fechar automaticamente desmontagens parciais mais antigas que 14 dias
router.post('/auto-close-partials', async (req, res) => {
    try {
        const fourteenDaysAgo = new Date();
        fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
        const limitDateStr = fourteenDaysAgo.toISOString();
        
        const partials = await db.all(
            \`SELECT id, event_name FROM disassemblies 
             WHERE (is_total = 0 OR is_total IS NULL) 
             AND (justification IS NULL OR justification = '') 
             AND date(created_at) < date(?)\`,
            [limitDateStr]
        );

        if (!partials || partials.length === 0) {
            return res.json({ closedCount: 0 });
        }

        let closedCount = 0;
        for (const p of partials) {
            await db.run(
                \`UPDATE disassemblies SET is_total = 1, justification = ? WHERE id = ?\`,
                ['Automático: Mais de 14 dias em parcial', p.id]
            );

            await db.run(
                'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                [req.user.id, 'auto_close', 'disassembly', p.id, JSON.stringify({ action: 'auto_closed', event_name: p.event_name, reason: 'Prazo excedido' })]
            );

            try {
                const event_name = p.event_name;
                const assemblies = await db.all('SELECT scanned_labels FROM assemblies WHERE event_name = ?', [event_name]);
                const allAssembledIds = new Set();
                for (const a of assemblies) {
                    try {
                        const labels = JSON.parse(a.scanned_labels);
                        labels.forEach(l => { allAssembledIds.add(Number(typeof l === 'object' ? l.id : l)); });
                    } catch(e) {}
                }

                const disassemblies = await db.all('SELECT scanned_labels FROM disassemblies WHERE event_name = ?', [event_name]);
                const disassembledIds = new Set();
                for (const d of disassemblies) {
                    try {
                        const labels = JSON.parse(d.scanned_labels);
                        labels.forEach(l => { disassembledIds.add(Number(typeof l === 'object' ? l.id : l)); });
                    } catch(e) {}
                }

                for (const assembledId of allAssembledIds) {
                    if (!disassembledIds.has(assembledId)) {
                        await db.run('UPDATE labels SET status = ? WHERE id = ?', ['consumida', assembledId]);
                        await db.run(
                            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
                            [req.user.id, 'consume', 'label', assembledId, JSON.stringify({ reason: 'Encerrado por tempo limite (14 dias) na desmontagem', event_name })]
                        );
                    }
                }
            } catch (statusError) {
                console.error('Erro ao atualizar status das etiquetas no auto-close:', statusError);
            }

            closedCount++;
        }

        res.json({ closedCount });
    } catch (error) {
        console.error('Erro no auto-close de desmontagens:', error);
        res.status(500).json({ error: 'Erro ao auto-fechar desmontagens', details: error.message });
    }
});

// Salvar uma desmontagem
`;

c = c.replace('// Salvar uma desmontagem\r\n', newRoute);
c = c.replace('// Salvar uma desmontagem\n', newRoute);

fs.writeFileSync('routes/disassemblies.routes.js', c);
console.log('Route added.');
