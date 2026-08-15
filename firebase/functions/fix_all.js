const fs = require('fs');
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
        const loginRes = await apiRequest('/auth/login', 'POST', { username: 'admin', password: 'admin123' });
        const token = loginRes.token;

        const disassemblies = await apiRequest('/disassemblies', 'GET', null, token);
        const assemblies = await apiRequest('/assemblies', 'GET', null, token);

        console.log("Procurando eventos com diferença entre montagem e desmontagem...\n");

        for (const targetDisassembly of disassemblies) {
            const eventAssemblies = assemblies.filter(a => a.event_name === targetDisassembly.event_name);
            let totalMontado = 0;
            eventAssemblies.forEach(a => totalMontado += parseFloat(a.total_value || 0));

            const totalDesmontado = parseFloat(targetDisassembly.total_value || 0);

            if (totalMontado > totalDesmontado && totalMontado > 0) {
                const diferenca = totalMontado - totalDesmontado;
                console.log(`- ${targetDisassembly.event_name}: Montado=${totalMontado} | Desmontado=${totalDesmontado} | DIFERENÇA=${diferenca}`);
                
                // Aplicar a correção automaticamente
                const payload = {
                    event_name: targetDisassembly.event_name,
                    event_id: targetDisassembly.event_id,
                    scanned_labels: [],
                    total_value: diferenca,
                    loose_change: diferenca,
                    justification: "Correção de sistema (Troco Avulso perdido no bug anterior) via script"
                };
                const putRes = await apiRequest(`/disassemblies/${targetDisassembly.id}`, 'PUT', payload, token);
                console.log(`  -> Corrigido! (+${diferenca})`);
            }
        }
        console.log("\nFim!");
    } catch(e) {
        console.error("ERRO:", e);
    }
}

run();
