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

        console.log("Buscando labels...");
        const allLabels = await apiRequest('/labels', 'GET', null, token);
        const eventLabels = allLabels.filter(l => l.event_name === 'ABRE CAMPO - 2 DIA');
        
        let sum = 0;
        let counts = {};
        for(let l of eventLabels) {
            let val = getLabelValue(l.note_type);
            sum += val;
            counts[l.status] = (counts[l.status] || 0) + 1;
        }

        console.log(`Encontradas ${eventLabels.length} etiquetas para ABRE CAMPO - 2 DIA na tabela labels`);
        console.log(`SOMA DELAS: ${sum}`);
        console.log(`Status das etiquetas:`, counts);
        
    } catch(e) {
        console.error(e);
    }
}
run();
