const express = require('express');
const router = express.Router();
const authService = require('../auth');
const dbInstance = require('../database');

// Todas as rotas requerem autenticação
router.use(authService.authMiddleware.bind(authService));

function normalizeFluxoEspecie(raw) {
    const clean = String(raw || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, '');
    if (clean === 'muitoalto') return 'Muito Alto';
    if (clean === 'alto') return 'Alto';
    if (clean === 'baixo') return 'Baixo';
    return 'Médio';
}

// GET /api/clients - Retorna todos os clientes
router.get('/', async (req, res) => {
    try {
        const db = dbInstance.db;
        const snapshot = await db.collection('b2b_clients')
                                 .orderBy('name', 'asc')
                                 .get();
        const clients = [];
        snapshot.forEach(doc => {
            const data = doc.data() || {};
            clients.push({
                id: doc.id,
                ...data,
                fluxo_especie: normalizeFluxoEspecie(data.fluxo_especie)
            });
        });
        res.json(clients);
    } catch (error) {
        console.error('Erro ao buscar clientes:', error);
        res.status(500).json({ error: 'Erro ao buscar clientes B2B' });
    }
});

// POST /api/clients - Cria um novo cliente
router.post('/', async (req, res) => {
    try {
        const db = dbInstance.db;
        const { name, cities, notes, fluxo_especie } = req.body;
        
        if (!name || typeof name !== 'string' || !name.trim()) {
            return res.status(400).json({ error: 'O nome do cliente é obrigatório' });
        }

        const clientData = {
            name: name.trim(),
            cities: (cities && typeof cities === 'string') ? cities.trim() : '',
            notes: (notes && typeof notes === 'string') ? notes.trim() : '',
            fluxo_especie: normalizeFluxoEspecie(fluxo_especie),
            created_at: new Date().toISOString()
        };

        const docRef = await db.collection('b2b_clients').add(clientData);
        res.status(201).json({ id: docRef.id, ...clientData });
    } catch (error) {
        console.error('Erro ao criar cliente:', error);
        res.status(500).json({ error: 'Erro ao criar cliente B2B' });
    }
});

// PUT /api/clients/:id - Atualiza um cliente existente
router.put('/:id', async (req, res) => {
    try {
        const db = dbInstance.db;
        const { id } = req.params;
        const { name, cities, notes, fluxo_especie } = req.body;
        
        if (!name || typeof name !== 'string' || !name.trim()) {
            return res.status(400).json({ error: 'O nome do cliente é obrigatório' });
        }

        const docRef = db.collection('b2b_clients').doc(id);
        const doc = await docRef.get();
        if (!doc.exists) {
            return res.status(404).json({ error: 'Cliente não encontrado' });
        }

        const currentData = doc.data() || {};
        const nextFluxo = fluxo_especie !== undefined
            ? normalizeFluxoEspecie(fluxo_especie)
            : normalizeFluxoEspecie(currentData.fluxo_especie);

        const updateData = {
            name: name.trim(),
            cities: (cities && typeof cities === 'string') ? cities.trim() : '',
            notes: notes !== undefined ? ((notes && typeof notes === 'string') ? notes.trim() : '') : (currentData.notes || ''),
            fluxo_especie: nextFluxo,
            updated_at: new Date().toISOString()
        };

        await docRef.update(updateData);
        res.json({ id, ...currentData, ...updateData });
    } catch (error) {
        console.error('Erro ao atualizar cliente:', error);
        res.status(500).json({ error: 'Erro ao atualizar cliente B2B' });
    }
});

// PATCH /api/clients/:id/fluxo - Atualiza rapidamente apenas o fluxo de espécie do parceiro
router.patch('/:id/fluxo', async (req, res) => {
    try {
        const db = dbInstance.db;
        const { id } = req.params;
        const { fluxo_especie } = req.body;

        const docRef = db.collection('b2b_clients').doc(id);
        const doc = await docRef.get();
        if (!doc.exists) {
            return res.status(404).json({ error: 'Cliente não encontrado' });
        }

        const normalizedFluxo = normalizeFluxoEspecie(fluxo_especie);
        const updateData = {
            fluxo_especie: normalizedFluxo,
            updated_at: new Date().toISOString()
        };

        await docRef.update(updateData);
        res.json({ id, ...doc.data(), ...updateData });
    } catch (error) {
        console.error('Erro ao atualizar fluxo do parceiro:', error);
        res.status(500).json({ error: 'Erro ao atualizar fluxo do parceiro' });
    }
});

// DELETE /api/clients/:id - Exclui um cliente
router.delete('/:id', async (req, res) => {
    try {
        const db = dbInstance.db;
        const { id } = req.params;
        
        // Verificar se existem montagens atreladas a este cliente
        const linkedAssemblies = await dbInstance.all('SELECT id FROM assemblies WHERE client_id = ?', [id]);
        if (linkedAssemblies && linkedAssemblies.length > 0) {
            return res.status(400).json({ error: 'Não é possível excluir o parceiro, pois existem eventos/trocos atrelados a ele.' });
        }
        
        const docRef = db.collection('b2b_clients').doc(id);
        const doc = await docRef.get();
        if (!doc.exists) {
            return res.status(404).json({ error: 'Cliente não encontrado' });
        }

        await docRef.delete();
        res.json({ message: 'Cliente excluído com sucesso' });
    } catch (error) {
        console.error('Erro ao excluir cliente:', error);
        res.status(500).json({ error: 'Erro ao excluir cliente B2B' });
    }
});

module.exports = router;
