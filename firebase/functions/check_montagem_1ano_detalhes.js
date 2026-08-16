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
        const alvo = assemblies.filter(a => a.event_name && a.event_name.toUpperCase().includes('1 ANO COMITIVA'));
        
        for (let a of alvo) {
            console.log(`- Montagem ID: ${a.id} | Evento: ${a.event_name}`);
            let counts = {};
            let sum = 0;
            if (a.scanned_labels_data) {
                a.scanned_labels_data.forEach(lbl => {
                    let v = getLabelValue(lbl.note_type);
                    sum += v;
                    counts[lbl.note_type] = (counts[lbl.note_type] || 0) + 1;
                });
            }
            console.log(`Tipos de notas:`, counts);
            console.log(`Soma calculada pelo getLabelValue local: ${sum}`);
            console.log(`Troco Avulso na montagem (loose_change): ${a.loose_change}`);
            console.log(`Total Value no DB: ${a.total_value}`);
        }
        
    } catch(e) {
        console.error(e);
    }
}
run();
