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

async function run() {
    try {
        console.log("Logando...");
        const loginRes = await apiRequest('/auth/login', 'POST', { username: 'admin', password: 'admin123' });
        const token = loginRes.token;

        console.log("Analisando montagens (assemblies)...");
        const assemblies = await apiRequest('/assemblies', 'GET', null, token);
        const allLabels = await apiRequest('/labels', 'GET', null, token);

        const alvo = assemblies.filter(a => a.event_name && a.event_name.toUpperCase().includes('1 ANO COMITIVA'));
        
        console.log(`Encontradas ${alvo.length} montagens para 1 ANO COMITIVA`);
        
        for (let a of alvo) {
            console.log(`- Montagem ID: ${a.id} | Evento: ${a.event_name}`);
            console.log(`  -> total_value no BD: ${a.total_value}`);
            
            // Vamos somar as etiquetas da tabela labels que estao como 'montada' ou 'aguardando' ou 'em reutilizacao' pra esse evento
            // Wait, assemblies might have their own scanned_labels_data or we can check the labels table.
            
            let sumFromPayload = 0;
            if (a.scanned_labels_data) {
                a.scanned_labels_data.forEach(lbl => sumFromPayload += getLabelValue(lbl.note_type));
            }
            console.log(`  -> Soma das etiquetas no JSON (scanned_labels_data): ${sumFromPayload}`);
            
            const eventLabels = allLabels.filter(l => l.event_name === a.event_name);
            let totalEverSent = 0;
            eventLabels.forEach(l => {
                // If it was ever assigned to this event, its value counts towards the total sent?
                // Actually in 'montagem', any label assigned to the event means it was sent.
                totalEverSent += getLabelValue(l.note_type);
            });
            console.log(`  -> Soma de TODAS as etiquetas atreladas ao evento na tabela labels: ${totalEverSent}`);
        }
        
    } catch(e) {
        console.error(e);
    }
}
run();
