const express = require('express');
const router = express.Router();
const db = require('../database');
const authService = require('../auth');

// === DEBUG ENDPOINTS (sem auth) ===

router.get('/debug-managers', async (req, res) => {
    try {
        const managers = await db.all('SELECT * FROM managers WHERE status = ?', ['active']);
        managers.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        res.json(managers || []);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.get('/debug-stats', async (req, res) => {
    try {
        const managers = await db.all('SELECT * FROM managers');
        const breakages = await db.all('SELECT * FROM manager_breakages');
        const assemblies = await db.all('SELECT * FROM assemblies');
        const disassemblies = await db.all('SELECT * FROM disassemblies');

        const statsMap = {};
        managers.forEach(m => {
            statsMap[String(m.id)] = {
                manager_id: m.id,
                manager_name: m.name,
                status: m.status,
                linked_trocos: 0,
                breakages_count: 0,
                total_breakage_value: 0
            };
        });

        // Count linked trocos
        const allTrocos = [...assemblies, ...disassemblies];
        for (const troco of allTrocos) {
            if (!troco.manager_ids) continue;
            try {
                const ids = JSON.parse(troco.manager_ids);
                if (!Array.isArray(ids)) continue;
                for (const mid of ids) {
                    const stat = statsMap[String(mid)];
                    if (stat) stat.linked_trocos++;
                }
            } catch(e) { /* ignore */ }
        }

        breakages.forEach(b => {
            const stat = statsMap[String(b.manager_id)];
            if (stat) {
                stat.breakages_count++;
                stat.total_breakage_value += (b.breakage_value || 0);
            }
        });

        const statsArray = Object.values(statsMap).filter(s => s.breakages_count > 0 || s.linked_trocos > 0);
        statsArray.sort((a, b) => b.total_breakage_value - a.total_breakage_value);
        
        res.json(statsArray);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.get('/debug-breakages', async (req, res) => {
    try {
        const breakages = await db.all('SELECT * FROM manager_breakages');
        const disassemblies = await db.all('SELECT * FROM disassemblies');
        const disWithManagers = disassemblies.filter(d => d.manager_ids && d.manager_ids !== '[]').map(d => ({
            id: d.id,
            event_name: d.event_name,
            manager_ids: d.manager_ids,
            created_at: d.created_at
        }));
        res.json({ breakages, disassemblies_with_managers: disWithManagers });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// === AUTH MIDDLEWARE (tudo abaixo requer login) ===
router.use(authService.authMiddleware.bind(authService));

// Listar todos os gerentes ativos
router.get('/managers', async (req, res) => {
    try {
        const managers = await db.all("SELECT * FROM managers WHERE status = 'active'");
        managers.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        res.json(managers);
    } catch (error) {
        console.error('Erro ao buscar gerentes:', error);
        res.status(500).json({ error: 'Erro ao buscar gerentes' });
    }
});

// Cadastrar novo gerente (com verificação de nome similar)
router.post('/managers', async (req, res) => {
    const { name, force } = req.body;
    if (!name || !name.trim()) {
        return res.status(400).json({ error: 'Nome é obrigatório' });
    }

    const trimmedName = name.trim().toUpperCase();

    try {
        // Check for exact duplicate
        const allManagers = await db.all('SELECT * FROM managers');
        const exactMatch = allManagers.find(m => (m.name || '').toUpperCase() === trimmedName);
        if (exactMatch) {
            if (exactMatch.status === 'inactive') {
                // Reactivate
                await db.run("UPDATE managers SET status = 'active' WHERE id = ?", [exactMatch.id]);
                return res.json({ ...exactMatch, status: 'active', reactivated: true });
            }
            return res.status(409).json({ error: 'Gerente já cadastrado com este nome.' });
        }

        // Check for similar names (unless force=true)
        if (!force) {
            const similarManagers = allManagers.filter(m => {
                const mName = (m.name || '').toUpperCase();
                // Check if one name contains the other, or Levenshtein-like similarity
                if (mName.includes(trimmedName) || trimmedName.includes(mName)) return true;
                // Check first name match
                const firstName1 = trimmedName.split(' ')[0];
                const firstName2 = mName.split(' ')[0];
                if (firstName1.length > 2 && firstName1 === firstName2) return true;
                return false;
            }).filter(m => m.status === 'active');

            if (similarManagers.length > 0) {
                return res.status(409).json({ 
                    error: 'similar',
                    message: `Nome similar encontrado: ${similarManagers.map(m => m.name).join(', ')}. Deseja adicionar mesmo assim?`,
                    similar: similarManagers.map(m => ({ id: m.id, name: m.name }))
                });
            }
        }

        const result = await db.run(
            "INSERT INTO managers (name, status, created_at) VALUES (?, 'active', CURRENT_TIMESTAMP)",
            [trimmedName]
        );
        res.json({ id: result.id, name: trimmedName, status: 'active' });
    } catch (error) {
        console.error('Erro ao salvar gerente:', error);
        res.status(500).json({ error: 'Erro ao salvar gerente' });
    }
});

// Atualizar nome do gerente
router.put('/managers/:id', async (req, res) => {
    const { id } = req.params;
    const { name } = req.body;
    if (!name || !name.trim()) {
        return res.status(400).json({ error: 'Nome é obrigatório' });
    }
    try {
        const trimmedName = name.trim().toUpperCase();
        await db.run('UPDATE managers SET name = ? WHERE id = ?', [trimmedName, id]);
        res.json({ id, name: trimmedName, success: true });
    } catch (error) {
        console.error('Erro ao atualizar gerente:', error);
        res.status(500).json({ error: 'Erro ao atualizar gerente' });
    }
});

// Inativar um gerente (soft delete)
router.delete('/managers/:id', async (req, res) => {
    const { id } = req.params;
    try {
        await db.run("UPDATE managers SET status = 'inactive' WHERE id = ?", [id]);
        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao remover gerente:', error);
        res.status(500).json({ error: 'Erro ao remover gerente' });
    }
});

// Obter dados da Black List agregados
router.get('/stats', async (req, res) => {
    try {
        const managers = await db.all("SELECT * FROM managers WHERE status = 'active'");
        const breakages = await db.all('SELECT * FROM manager_breakages');
        const assemblies = await db.all('SELECT * FROM assemblies');
        const disassemblies = await db.all('SELECT * FROM disassemblies');

        const statsMap = {};
        managers.forEach(m => {
            statsMap[String(m.id)] = {
                manager_id: m.id,
                manager_name: m.name,
                linked_trocos: 0,
                breakages_count: 0,
                total_breakage_value: 0,
                replacement_count: 0,
                total_replacement_value: 0
            };
        });

        // Count linked trocos from assemblies and disassemblies
        const allTrocos = [...assemblies, ...disassemblies];
        for (const troco of allTrocos) {
            if (!troco.manager_ids) continue;
            try {
                const ids = JSON.parse(troco.manager_ids);
                if (!Array.isArray(ids)) continue;
                for (const mid of ids) {
                    const key = String(mid);
                    const stat = statsMap[key];
                    if (stat) stat.linked_trocos++;
                }
            } catch(e) { /* ignore parse errors */ }
        }

        // Count breakages
        breakages.forEach(b => {
            const key = String(b.manager_id);
            const stat = statsMap[key];
            if (stat) {
                if ((b.breakage_value || 0) > 0) {
                    stat.breakages_count++;
                    stat.total_breakage_value += (b.breakage_value || 0);
                    if (b.replacement_needed || b.replacement_needed === 1 || b.replacement_needed === '1') {
                        stat.replacement_count++;
                        stat.total_replacement_value += (b.breakage_value || 0);
                    }
                }
            }
        });

        // Sort: most linked first, then by breakage value, then alphabetically
        const statsArray = Object.values(statsMap);
        statsArray.sort((a, b) => {
            if (b.linked_trocos !== a.linked_trocos) return b.linked_trocos - a.linked_trocos;
            if (b.total_breakage_value !== a.total_breakage_value) return b.total_breakage_value - a.total_breakage_value;
            return (a.manager_name || '').localeCompare(b.manager_name || '');
        });
        
        res.json(statsArray);
    } catch (error) {
        console.error('Erro ao buscar estatísticas da Black List:', error);
        res.status(500).json({ error: 'Erro ao buscar estatísticas' });
    }
});

module.exports = router;
