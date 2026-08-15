const https = require('https');

async function apiRequest(path, method, body, token) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: 'etiqueta-lm-core.web.app',
            port: 443,
            path: '/api' + path,
            method: method,
            headers: {
                'Content-Type': 'application/json'
            }
        };
        if (token) {
            options.headers['Authorization'] = 'Bearer ' + token;
        }

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => { data += chunk; });
            res.on('end', () => {
                if (res.statusCode >= 400) {
                    reject(new Error(`API Error: ${res.statusCode} - ${data}`));
                } else {
                    resolve(JSON.parse(data));
                }
            });
        });
        req.on('error', reject);
        if (body) {
            req.write(JSON.stringify(body));
        }
        req.end();
    });
}

function getLabelValue(type) {
    if (!type) return 0;
    type = String(type).toLowerCase();
    if (type === '2') return 200;
    if (type === '5' || type === '10') return 300;
    if (type === 'bloco') return 250;
    if (type === 'moedas' || type === 'moeda') return 50;
    if (type === 'moedas_miudas' || type === 'moedas miudas') return 10;
    return 0;
}

async function run() {
    try {
        console.log("Logando...");
        const loginRes = await apiRequest('/auth/login', 'POST', { username: 'admin', password: 'admin123' });
        const token = loginRes.token;

        const allLabels = await apiRequest('/labels', 'GET', null, token);
        const disassemblies = await apiRequest('/disassemblies', 'GET', null, token);
        let countFixed = 0;
        
        for (let d of disassemblies) {
            const eventLabels = allLabels.filter(l => l.event_name === d.event_name);
            let realSum = 0;
            for(let l of eventLabels) {
                realSum += getLabelValue(l.note_type);
            }
            
            const currentTotalValue = parseFloat(d.total_value) || 0;
            const looseChange = parseFloat(d.loose_change) || 0;
            const expectedTotal = realSum + looseChange;
            
            if (expectedTotal > currentTotalValue && realSum > 0) {
                console.log(`Evento ${d.event_name} (ID ${d.id}):`);
                console.log(`  -> DB total_value: ${currentTotalValue}`);
                console.log(`  -> Soma REAL de TODAS as etiquetas na tabela labels: ${realSum}`);
                console.log(`  -> Valor esperado (Soma + Avulso): ${expectedTotal}`);
                
                const payload = {
                    event_name: d.event_name,
                    event_id: d.event_id,
                    scanned_labels: eventLabels, // FORCE OVERWRITE WITH ALL LABELS!
                    total_value: expectedTotal - currentTotalValue, // ADD DIFF
                    loose_change: 0,
                    justification: d.justification || "Recuperação de etiquetas perdidas no bug"
                };
                
                await apiRequest(`/disassemblies/${d.id}`, 'PUT', payload, token);
                console.log(`  [OK] Valores e etiquetas recuperados!`);
                countFixed++;
            }
        }
        
        console.log(`Finalizado! ${countFixed} eventos restaurados com sucesso a partir da tabela labels.`);
    } catch(e) {
        console.error(e);
    }
}
run();
