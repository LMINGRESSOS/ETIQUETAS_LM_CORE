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
        console.log("Logando...");
        const loginRes = await apiRequest('/auth/login', 'POST', { username: 'admin', password: 'admin123' });
        const token = loginRes.token;

        const targetEvent = "cavalgada";
        console.log("Buscando desmontagens...");
        const disassemblies = await apiRequest('/disassemblies', 'GET', null, token);
        const targets = disassemblies.filter(d => (d.event_name || '').toLowerCase().includes(targetEvent.toLowerCase()));

        if (targets.length === 0) {
            console.log("Nenhuma desmontagem encontrada com esse nome.");
            disassemblies.slice(0,10).forEach(d => console.log(d.event_name));
            return;
        }

        for (const targetDisassembly of targets) {
            console.log(`\nDesmontagem: ${targetDisassembly.event_name} (ID: ${targetDisassembly.id})`);
            console.log(`Total Desmontado Registrado: ${targetDisassembly.total_value}`);
            
            // Buscar as montagens para saber o total_montado
            const assemblies = await apiRequest('/assemblies', 'GET', null, token);
            const eventAssemblies = assemblies.filter(a => a.event_name === targetDisassembly.event_name);
            let totalMontado = 0;
            eventAssemblies.forEach(a => totalMontado += parseFloat(a.total_value || 0));
            console.log(`Total Montado (Soma das montagens): ${totalMontado}`);

            if (totalMontado > parseFloat(targetDisassembly.total_value)) {
                const diferenca = totalMontado - parseFloat(targetDisassembly.total_value);
                console.log(`Corrigindo diferença de: ${diferenca}`);
                
                const payload = {
                    event_name: targetDisassembly.event_name,
                    event_id: targetDisassembly.event_id,
                    scanned_labels: [],
                    total_value: diferenca,
                    loose_change: diferenca,
                    justification: "Correção de sistema (Troco Avulso não somado anteriormente) via script"
                };

                const putRes = await apiRequest(`/disassemblies/${targetDisassembly.id}`, 'PUT', payload, token);
                console.log("Corrigido com sucesso!", putRes);
            } else {
                console.log("Valor já parece estar correto ou superior ao montado.");
            }
        }

        console.log("\nConcluído!");
    } catch(e) {
        console.error("ERRO:", e);
    }
}

run();
