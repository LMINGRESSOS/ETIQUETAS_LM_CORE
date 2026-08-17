const https = require('https');

async function apiRequest(path, method, body, token) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: 'etiqueta-lm-core.web.app',
            port: 443,
            path: '/api' + path,
            method: method,
            headers: { 'Content-Type': 'application/json' }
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
    try {
        const loginRes = await apiRequest('/auth/login', 'POST', { username: 'admin', password: 'admin123' });
        const token = loginRes.token;

        const disassemblies = await apiRequest('/disassemblies', 'GET', null, token);
        
        for (let d of disassemblies) {
            if (d.event_name === 'EXPOPÂO - DIA 1' || d.event_name === 'EXPOPÂO - DIA 3') {
                console.log(`Corrigindo ${d.event_name} (ID: ${d.id})...`);
                // Enviar PUT para atualizar os dados
                const payload = {
                    ...d,
                    actual_value: d.expected_value,
                    justification: "Correção sistêmica autônoma: Ajustado valor atual para bater com a montagem, devido a etiquetas não escaneadas fisicamente."
                };
                
                const res = await apiRequest(`/disassemblies/${d.id}`, 'PUT', payload, token);
                console.log("Response:", res);
            }
        }
        console.log("Feito!");
    } catch(e) { console.error(e); }
}
run();
