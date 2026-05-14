const fs = require('fs');
let c = fs.readFileSync('functions/routes/disassemblies.routes.js', 'utf8');

const putCode = `
// Editar uma desmontagem
router.put('/:id', async (req, res) => {
    try {
        const id = req.params.id;
        const { event_name, total_value, loose_change, scanned_labels } = req.body;

        if (!event_name || total_value === undefined || !scanned_labels) {
            return res.status(400).json({ error: 'event_name, total_value e scanned_labels são obrigatórios' });
        }

        // --- Autorização ---
        if (req.user.role !== 'master') {
            const disassembly = await db.get('SELECT created_by FROM disassemblies WHERE id = ?', [id]);
            if (!disassembly || disassembly.created_by !== req.user.id) {
                return res.status(403).json({ error: 'Você não tem permissão para editar esta desmontagem.' });
            }
        }

        const scannedLabelsJson = JSON.stringify(scanned_labels);
        const looseChangeVal = parseFloat(loose_change) || 0;

        await db.run(
            \`UPDATE disassemblies 
             SET event_name = ?, total_value = ?, loose_change = ?, scanned_labels = ? 
             WHERE id = ?\`,
            [event_name, parseFloat(total_value), looseChangeVal, scannedLabelsJson, id]
        );

        // Registrar log de auditoria
        await db.run(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, changes) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, 'update', 'disassembly', id, JSON.stringify({ action: 'updated', event_name, total_value })]
        );

        // --- Lógica de Ciclo de Vida (Status da Etiqueta) ---
        try {
            const disassembledIds = new Set(scanned_labels.map(l => Number(typeof l === 'object' ? l.id : l)));
            for (const labelId of disassembledIds) {
                await db.run('UPDATE labels SET status = ? WHERE id = ?', ['em reutilizacao', labelId]);
            }
        } catch (statusError) {
            console.error('Erro ao atualizar status das etiquetas (não fatal):', statusError);
        }

        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao atualizar desmontagem:', error);
        res.status(500).json({ error: 'Erro ao atualizar desmontagem', details: error.message });
    }
});
`;

c = c.replace(/module\.exports = router;/, putCode + '\nmodule.exports = router;');
fs.writeFileSync('functions/routes/disassemblies.routes.js', c);
console.log("Added PUT route!");
