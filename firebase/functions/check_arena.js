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

        const assemblies = await apiRequest('/assemblies', 'GET', null, token);
        const disassemblies = await apiRequest('/disassemblies', 'GET', null, token);
        
        const arenaA = assemblies.filter(a => a.event_name && a.event_name.toUpperCase().includes('ARENA'));
        const arenaD = disassemblies.filter(d => d.event_name && d.event_name.toUpperCase().includes('ARENA'));

        for (let a of arenaA) {
            let calc = 0;
            if (a.scanned_labels_data) {
                a.scanned_labels_data.forEach(lbl => {
                    let val = 0;
                    let type = String(lbl.note_type).toLowerCase();
                    if (type === '2') val = 200;
                    if (type === '5' || type === '10') val = 300;
                    if (type === 'bloco') val = 250;
                    if (type === 'moedas' || type === 'moeda') val = 50;
                    if (type === 'moedas_miudas' || type === 'moedas miudas') val = 10;
                    calc += val;
                });
            }
            calc += parseFloat(a.loose_change || 0);
            console.log(`MONTAGEM: ${a.event_name} | Total: ${a.total_value} | Calc: ${calc} | Labels: ${a.scanned_labels_data ? a.scanned_labels_data.length : 0} | TrocoAv: ${a.loose_change}`);
            if (calc !== parseFloat(a.total_value)) console.log("  !!! MISMATCH DETECTED !!!");
        }

        for (let d of arenaD) {
            console.log(`DESMONTAGEM: ${d.event_name} | Esperado: ${d.expected_value} | Atual: ${d.actual_value} | Diferença: ${parseFloat(d.actual_value||0) - parseFloat(d.expected_value||0)}`);
        }
    } catch(e) { console.error(e); }
}
run();
