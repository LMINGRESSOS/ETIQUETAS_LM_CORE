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

        const assemblies = await apiRequest('/assemblies', 'GET', null, token);
        const allLabels = await apiRequest('/labels', 'GET', null, token);
        const validLabelIds = new Set(allLabels.map(l => Number(l.id)));
        
        let anomalies = [];
        
        for (let a of assemblies) {
            if (!a.scanned_labels_data) continue;
            
            let missingLabels = [];
            let missingValue = 0;
            
            let validLabelsData = [];
            
            a.scanned_labels_data.forEach(lbl => {
                const id = Number(lbl.id);
                if (!validLabelIds.has(id)) {
                    missingLabels.push(id);
                    missingValue += getLabelValue(lbl.note_type);
                } else {
                    validLabelsData.push(lbl);
                }
            });
            
            if (missingLabels.length > 0) {
                console.log(`Montagem ID ${a.id} (${a.event_name}) tem ${missingLabels.length} etiquetas INEXISTENTES. Valor extra: ${missingValue}`);
                console.log(`IDs inexistentes: ${missingLabels.join(', ')}`);
                anomalies.push({
                    assembly_id: a.id,
                    event_name: a.event_name,
                    missingLabels: missingLabels,
                    valueToDeduct: missingValue,
                    validLabelsData: validLabelsData,
                    current_total: a.total_value
                });
            }
        }
        
        console.log(`Encontradas ${anomalies.length} montagens com etiquetas inexistentes.`);
        
        // Fix them!
        for (let anomaly of anomalies) {
            const newTotal = parseFloat(anomaly.current_total) - anomaly.valueToDeduct;
            const payload = {
                event_name: anomaly.event_name,
                total_value: newTotal < 0 ? 0 : newTotal,
                scanned_labels: anomaly.validLabelsData
                // we don't know the exact other fields, wait, if we PUT, we overwrite.
                // But my newly fixed PUT route MERGES labels!
                // Wait! If my PUT route merges labels, sending `validLabelsData` will just MERGE them with the existing ones, so they WON'T be removed!
                // To remove them, I must update SQLite directly!
            };
            console.log(`Precisamos consertar ${anomaly.event_name} - subtrair ${anomaly.valueToDeduct}`);
        }
        
    } catch(e) {
        console.error(e);
    }
}
run();
