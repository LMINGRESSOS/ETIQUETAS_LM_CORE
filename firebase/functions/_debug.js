const https = require('https');

function apiGet(path, token) {
    return new Promise((resolve, reject) => {
        const url = new URL('https://etiqueta-lm-core.web.app' + path);
        const options = {
            hostname: url.hostname,
            path: url.pathname + url.search,
            headers: token ? { 'Authorization': 'Bearer ' + token } : {}
        };
        https.get(options, res => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try { resolve(JSON.parse(data)); } catch(e) { resolve(data); }
            });
        }).on('error', reject);
    });
}

function apiPost(path, body) {
    return new Promise((resolve, reject) => {
        const url = new URL('https://etiqueta-lm-core.web.app' + path);
        const postData = JSON.stringify(body);
        const options = {
            hostname: url.hostname,
            path: url.pathname,
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(postData) }
        };
        const req = https.request(options, res => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try { resolve(JSON.parse(data)); } catch(e) { resolve(data); }
            });
        });
        req.on('error', reject);
        req.write(postData);
        req.end();
    });
}

(async () => {
    try {
        const loginRes = await apiPost('/api/auth/login', { username: 'emanuel', password: '250913' });
        const token = loginRes.token;

        // Buscar etiqueta 976
        const labels = await apiGet('/api/labels?search=976', token);
        console.log(`=== ETIQUETA #976 ===`);
        labels.forEach(l => {
            console.log(`  ID: ${l.id} | note_type: ${l.note_type} | status: ${l.status} | code: ${l.code} | event: ${l.event_name} | gen_date: ${l.generation_datetime} | source: ${l.source}`);
        });

        // Buscar todas as consumidas do tipo bloco
        const consumed = await apiGet('/api/labels?status=consumida', token);
        console.log(`\n=== ETIQUETAS CONSUMIDAS: ${consumed.length} ===`);
        consumed.forEach(l => {
            console.log(`  ID: ${l.id} | note_type: ${l.note_type} | status: ${l.status} | code: ${l.code} | event: ${l.event_name}`);
        });

        // Buscar etiquetas recentes (últimas geradas)
        const recent = await apiGet('/api/labels?start_date=2026-05-15&end_date=2026-05-15', token);
        console.log(`\n=== ETIQUETAS GERADAS HOJE (${recent.length}) ===`);
        recent.slice(0, 20).forEach(l => {
            console.log(`  ID: ${l.id} | note_type: ${l.note_type} | status: ${l.status} | code: ${l.code} | event: ${l.event_name} | gen: ${l.generation_datetime}`);
        });

    } catch(e) {
        console.error('Erro:', e);
    }
})();
