const https = require('https');
const BASE = 'etiqueta-lm-core.web.app';

function request(method, path, body, token) {
    return new Promise((resolve, reject) => {
        const opts = { hostname: BASE, path, method, headers: { 'Content-Type': 'application/json' } };
        if (token) opts.headers['Authorization'] = 'Bearer ' + token;
        const req = https.request(opts, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => resolve({ status: res.statusCode, data }));
        });
        req.on('error', reject);
        if (body) req.write(JSON.stringify(body));
        req.end();
    });
}

async function main() {
    const loginRes = await request('POST', '/api/auth/login', { username: 'admin', password: 'admin123' });
    const token = JSON.parse(loginRes.data).token;

    const asmRes = await request('GET', '/api/assemblies?start_date=2026-07-27&end_date=2026-08-02', null, token);
    const data = JSON.parse(asmRes.data);
    console.log('Assemblies this week:', data.length);
}

main().catch(e => console.error(e));
