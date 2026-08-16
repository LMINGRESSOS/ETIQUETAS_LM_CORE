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
                resolve(JSON.parse(data));
            });
        });
        req.on('error', reject);
        if (body) req.write(JSON.stringify(body));
        req.end();
    });
}

async function run() {
    try {
        console.log("Logando...");
        const loginRes = await apiRequest('/auth/login', 'POST', { username: 'admin', password: 'admin123' });
        const token = loginRes.token;

        const assemblies = await apiRequest('/assemblies', 'GET', null, token);
        const cavil = assemblies.filter(a => a.event_name && a.event_name.includes('CAVIL'));
        for(let c of cavil) {
            console.log("CAVIL Event:", c.event_name);
            console.log(" - total_value:", c.total_value);
            console.log(" - loose_change:", c.loose_change);
            console.log(" - scanned_labels:", c.scanned_labels);
            console.log(" - scanned_labels_data length:", c.scanned_labels_data ? c.scanned_labels_data.length : 0);
        }
    } catch(e) { console.error(e); }
}
run();
