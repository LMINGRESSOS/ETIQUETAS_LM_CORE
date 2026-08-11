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

    console.log('Testando /api/assemblies com datas...');
    const asmRes = await request('GET', '/api/assemblies?start_date=2026-07-20&end_date=2026-07-26', null, token);
    console.log('Status:', asmRes.status);
    console.log('Data:', asmRes.data.substring(0, 200));

    console.log('\nTestando /api/disassemblies com datas...');
    const disRes = await request('GET', '/api/disassemblies?start_date=2026-07-20&end_date=2026-07-26&date_type=montagem', null, token);
    console.log('Status:', disRes.status);
    console.log('Data:', disRes.data.substring(0, 200));
}

main().catch(e => console.error(e));
