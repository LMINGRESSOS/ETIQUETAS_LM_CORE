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

        console.log("Baixando montagens...");
        const assemblies = await apiRequest('/assemblies', 'GET', null, token);
        
        let mismatches = [];

        for (let a of assemblies) {
            let calculatedTotal = 0;
            if (a.scanned_labels_data) {
                for (let lbl of a.scanned_labels_data) {
                    calculatedTotal += getLabelValue(lbl.note_type);
                }
            }
            calculatedTotal += parseFloat(a.loose_change || 0);
            
            const currentTotal = parseFloat(a.total_value || 0);
            if (calculatedTotal !== currentTotal) {
                mismatches.push({
                    id: a.id,
                    event_name: a.event_name,
                    calculated: calculatedTotal,
                    current: currentTotal,
                    diff: calculatedTotal - currentTotal
                });
            }
        }
        
        console.log("Mismatches encontrados:");
        console.table(mismatches);
        
    } catch(e) {
        console.error(e);
    }
}
run();
