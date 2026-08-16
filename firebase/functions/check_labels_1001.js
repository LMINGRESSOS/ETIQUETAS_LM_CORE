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

async function run() {
    try {
        console.log("Logando...");
        const loginRes = await apiRequest('/auth/login', 'POST', { username: 'admin', password: 'admin123' });
        const token = loginRes.token;

        const allLabels = await apiRequest('/labels', 'GET', null, token);
        const idsToCheck = [950, 951, 924, 1001, 1004];
        
        for (let id of idsToCheck) {
            let label = allLabels.find(l => l.id === id);
            if (label) {
                console.log(`ID ${id}: status='${label.status}', event_name='${label.event_name}'`);
            } else {
                console.log(`ID ${id}: não encontrada na tabela labels`);
            }
        }
        
    } catch(e) {
        console.error(e);
    }
}
run();
