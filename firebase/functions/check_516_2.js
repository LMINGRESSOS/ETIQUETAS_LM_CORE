const fs = require('fs');
const https = require('https');

function getLabelValue(type) {
    if (!type) return 0;
    type = String(type).toLowerCase();
    if (type === '2') return 200;
    if (type === '5' || type === '10') return 300;
    if (type === 'bloco') return 250;
    if (type === 'moedas' || type === 'moeda') return 50;
    if (type === 'moedas_miudas' || type === 'moedas miudas') return 10;
    return 0;
}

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
        const alvo = disassemblies.find(d => d.id === 516); // Abre campo 2 dia
        
        let sum = 0;
        if (alvo.scanned_labels_data) {
            for (let lbl of alvo.scanned_labels_data) {
                sum += getLabelValue(lbl.note_type);
            }
        }
        console.log(`Desmontagem 516 (Abre campo 2 dia):`);
        console.log(`Total Banco de Dados: ${alvo.total_value}`);
        console.log(`Troco Avulso Banco: ${alvo.loose_change}`);
        console.log(`Soma REAL das etiquetas anexadas: ${sum}`);
        console.log(`Soma REAL + Avulso = ${sum + parseFloat(alvo.loose_change || 0)}`);

        // Busca montagem!
        const assemblies = await apiRequest('/assemblies', 'GET', null, token);
        const montagens = assemblies.filter(a => a.event_name === 'ABRE CAMPO - 2 DIA');
        let sumMontagem = 0;
        montagens.forEach(m => sumMontagem += parseFloat(m.total_value || 0));
        console.log(`\nMontagem total para este evento: ${sumMontagem}`);

    } catch(e) {
        console.error(e);
    }
}
run();
