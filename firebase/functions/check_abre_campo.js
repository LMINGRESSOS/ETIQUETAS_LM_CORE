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

        const disassemblies = await apiRequest('/disassemblies', 'GET', null, token);
        const targets = disassemblies.filter(d => (d.event_name || '').toLowerCase().includes("abre campo"));

        console.log("=== Desmontagens encontradas ===");
        let sumDB = 0;
        for (let d of targets) {
            console.log(`- ID ${d.id} | Evento: ${d.event_name} | Total Registrado (DB): ${d.total_value} | Troco Avulso: ${d.loose_change} | Finalizado: ${d.is_total}`);
            
            // Re-calcular a soma das etiquetas que estão lá DENTRO, só para ver
            let sumLidas = 0;
            if (d.scanned_labels_data) {
                d.scanned_labels_data.forEach(l => {
                    const note = String(l.note_type).toLowerCase();
                    if (note === '100 reais') sumLidas += 100;
                    else if (note === '50 reais') sumLidas += 50;
                    else if (note === '20 reais') sumLidas += 20;
                    else if (note === '10 reais') sumLidas += 10;
                    else if (note === '5 reais') sumLidas += 5;
                    else if (note === '2 reais') sumLidas += 2;
                    else if (note === 'moeda 1 real') sumLidas += 1;
                    else if (note === 'moeda 50 centavos') sumLidas += 0.5;
                    else if (note === 'moeda 25 centavos') sumLidas += 0.25;
                    else if (note === 'moeda 10 centavos') sumLidas += 0.1;
                    else if (note === 'moeda 5 centavos') sumLidas += 0.05;
                });
            }
            console.log(`  -> Soma real das etiquetas lidas neste registro = ${sumLidas}`);
            console.log(`  -> Soma real (Etiquetas + Avulso) = ${sumLidas + (parseFloat(d.loose_change)||0)}`);
            sumDB += parseFloat(d.total_value || 0);
        }
        console.log(`SOMA TOTAL NO BANCO DE DADOS: ${sumDB}`);

        console.log("\n=== Consultando Fluxo ===");
        const fluxoRaw = await apiRequest('/fluxo?month=all', 'GET', null, token);
        const fluxoData = fluxoRaw.fluxo || [];
        const fluxoTargets = fluxoData.filter(f => (f.event_name || '').toLowerCase().includes("abre campo"));
        
        for (let f of fluxoTargets) {
            console.log(`- Fluxo: ${f.event_name} | Montado: ${f.total_montado} | Desmontado: ${f.total_desmontado}`);
        }
        
    } catch(e) {
        console.error(e);
    }
}
run();
