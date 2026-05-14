const fs = require('fs');

// 1. Update functions/routes/blocagem.routes.js to add /status endpoint
let blocagemRoutes = fs.readFileSync('functions/routes/blocagem.routes.js', 'utf8');

const statusEndpoint = `
// GET /api/blocagem/status
// Retorna a previsão do mês e a contagem universal de etiquetas ativas no sistema
router.get('/status', async (req, res) => {
    try {
        const month = req.query.month || new Date().toISOString().slice(0, 7); // YYYY-MM
        
        // Buscar previsão
        const previsaoRow = await db.get(
            'SELECT * FROM blocagem_previsoes WHERE month = ?',
            [month]
        );
        
        // Buscar contagem de etiquetas (ignorando criador, universal)
        const labelsRows = await db.all(\`
            SELECT lower(note_type) as type, COUNT(*) as count 
            FROM labels 
            WHERE deleted_at IS NULL 
            AND status != 'desfeita' 
            AND substr(created_at, 1, 7) = ? 
            AND created_at >= '2026-04-27'
            GROUP BY lower(note_type)
        \`, [month]);

        const sistemaCounts = {
            tipo_2: 0,
            tipo_5: 0,
            tipo_10: 0,
            tipo_bloco: 0,
            tipo_moedas: 0
        };

        labelsRows.forEach(row => {
            const t = row.type;
            if (t === '2') sistemaCounts.tipo_2 = row.count;
            else if (t === '5') sistemaCounts.tipo_5 = row.count;
            else if (t === '10') sistemaCounts.tipo_10 = row.count;
            else if (t === 'bloco') sistemaCounts.tipo_bloco = row.count;
            else if (t === 'moedas') sistemaCounts.tipo_moedas = row.count;
        });

        res.json({
            previsao: previsaoRow || {
                month, tipo_2: 0, tipo_5: 0, tipo_10: 0, tipo_bloco: 0, tipo_moedas: 0
            },
            sistema: sistemaCounts
        });

    } catch (error) {
        console.error('Erro ao buscar status da blocagem:', error);
        res.status(500).json({ error: 'Erro ao buscar status da blocagem' });
    }
});

// POST /api/blocagem/previsao`;

blocagemRoutes = blocagemRoutes.replace(/\/\/ POST \/api\/blocagem\/previsao/, statusEndpoint);
fs.writeFileSync('functions/routes/blocagem.routes.js', blocagemRoutes);

// 2. Update public/js/app.js to use /status
let appJs = fs.readFileSync('public/js/app.js', 'utf8');

const newCheckBlocagem = `async checkBlocagem() {
        try {
            const now = new Date();
            const currentMonth = \`\${now.getFullYear()}-\${String(now.getMonth() + 1).padStart(2, '0')}\`;

            // Buscar status universal (previsão e contagem)
            const statusResponse = await this.apiRequest('/api/blocagem/status?month=' + currentMonth);
            if (!statusResponse.ok) return;
            const data = await statusResponse.json();
            
            const previsao = data.previsao;
            const sistemaCounts = data.sistema;

            const tipos = [
                { key: 'tipo_2',     type: '2',     label: 'Tipo 2' },
                { key: 'tipo_5',     type: '5',     label: 'Tipo 5' },
                { key: 'tipo_10',    type: '10',    label: 'Tipo 10' },
                { key: 'tipo_bloco', type: 'bloco', label: 'Bloco' },
                { key: 'tipo_moedas',type: 'moedas',label: 'Moedas' }
            ];

            const alertas = [];
            for (const t of tipos) {
                const previsto = parseInt(previsao[t.key], 10) || 0;
                if (previsto === 0) continue;
                
                const sistema = sistemaCounts[t.key] || 0;
                
                if (sistema < previsto) {
                    alertas.push({ label: t.label, sistema, previsto, faltam: previsto - sistema });
                }
            }

            if (alertas.length > 0) {
                this.showBlocagemAlert(alertas, currentMonth);
            }
        } catch (error) {`;

appJs = appJs.replace(/async checkBlocagem\(\) \{[\s\S]*?\}\s*\} catch \(error\) \{/, newCheckBlocagem + ' {');
fs.writeFileSync('public/js/app.js', appJs);

console.log('Fixed Blocagem universal count logic!');
