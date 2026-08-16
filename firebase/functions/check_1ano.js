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
        if (token) options.headers['Authorization'] = 'Bearer ' + token;

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => { data += chunk; });
            res.on('end', () => resolve(JSON.parse(data)));
        });
        req.on('error', reject);
        if (body) req.write(JSON.stringify(body));
        req.end();
    });
}

async function run() {
    const loginRes = await apiRequest('/auth/login', 'POST', { username: 'admin', password: 'admin123' });
    const assemblies = await apiRequest('/assemblies', 'GET', null, loginRes.token);
    const a = assemblies.find(x => x.id == 176);
    console.log(JSON.stringify(a, null, 2));
}
run();
