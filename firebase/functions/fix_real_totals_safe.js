const https = require('https');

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

async function run() {
    try {
        console.log("Logando...");
        const loginRes = await apiRequest('/auth/login', 'POST', { username: 'admin', password: 'admin123' });
        const token = loginRes.token;

        const disassemblies = await apiRequest('/disassemblies', 'GET', null, token);
        let correctedCount = 0;
        
        for (let d of disassemblies) {
            try {
                // Ignore string IDs from old DB
                if (typeof d.id === 'string' && isNaN(parseInt(d.id))) {
                    continue;
                }

                let sumLidas = 0;
                if (d.scanned_labels_data && Array.isArray(d.scanned_labels_data)) {
                    d.scanned_labels_data.forEach(lbl => {
                        sumLidas += getLabelValue(lbl.note_type);
                    });
                }
                
                const realLooseChange = parseFloat(d.loose_change) || 0;
                const correctTotal = sumLidas + realLooseChange;
                const currentTotal = parseFloat(d.total_value) || 0;
                
                if (Math.abs(correctTotal - currentTotal) > 0.01) {
                    console.log(`- ${d.event_name} (ID: ${d.id}): Atual=${currentTotal} | Correto=${correctTotal} (Etiquetas=${sumLidas}, Avulso=${realLooseChange})`);
                    
                    const payload = {
                        event_name: d.event_name,
                        event_id: d.event_id,
                        scanned_labels: [], 
                        total_value: correctTotal - currentTotal, 
                        loose_change: 0, 
                        justification: d.justification || "Recálculo automático"
                    };
                    
                    await apiRequest(`/disassemblies/${d.id}`, 'PUT', payload, token);
                    console.log(`  -> Corrigido!`);
                    correctedCount++;
                }
            } catch (innerErr) {
                console.error(`Erro ao processar ID ${d.id}:`, innerErr.message);
            }
        }
        
        console.log(`\nConcluído! ${correctedCount} eventos corrigidos com base na soma real.`);
    } catch(e) {
        console.error(e);
    }
}
run();
