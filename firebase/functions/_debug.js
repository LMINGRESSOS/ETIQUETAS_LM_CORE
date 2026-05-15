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
        if (!loginRes.token) { console.log('Login falhou:', loginRes); return; }
        const token = loginRes.token;

        const disassemblies = await apiGet('/api/disassemblies?start_date=2025-01-01&end_date=2027-12-31', token);
        const tardezinha = disassemblies.filter(d => d.event_name && d.event_name.toLowerCase().includes('tardezinha da copa'));
        
        console.log(`=== TARDEZINHA DA COPA: ${tardezinha.length} desmontagens ===\n`);
        
        tardezinha.forEach(d => {
            console.log(`ID: ${d.id} | Total: R$ ${d.total_value} | Loose: R$ ${d.loose_change} | Data: ${d.created_at}`);
            console.log(`is_total: ${d.is_total} | justification: ${d.justification || 'null'}`);
            
            // scanned_labels raw
            if (d.scanned_labels) {
                try {
                    const labels = JSON.parse(d.scanned_labels);
                    console.log(`\n  scanned_labels (salvos no banco): ${labels.length} etiquetas`);
                    labels.forEach((l, i) => {
                        if (typeof l === 'object') {
                            console.log(`    [${i}] ID: ${l.id} | note_type: ${l.note_type !== undefined ? l.note_type : 'UNDEFINED'} | code: ${l.code || 'null'}`);
                        } else {
                            console.log(`    [${i}] ID simples: ${l} (sem dados extras)`);
                        }
                    });
                } catch(e) { console.log('  Erro:', e.message); }
            } else {
                console.log('  scanned_labels: VAZIO/NULL');
            }

            // scanned_labels_data (enriquecido pela API)
            if (d.scanned_labels_data && d.scanned_labels_data.length > 0) {
                console.log(`\n  scanned_labels_data (enriquecido pela API): ${d.scanned_labels_data.length} etiquetas`);
                d.scanned_labels_data.forEach((l, i) => {
                    console.log(`    [${i}] ID: ${l.id} | note_type: ${l.note_type !== undefined ? l.note_type : 'UNDEFINED'} | code: ${l.code || 'null'}`);
                });
            } else {
                console.log('\n  scanned_labels_data: VAZIO (API nao enriqueceu)');
            }
            console.log('\n---');
        });

        // Buscar tambem na montagem pra comparar
        const assemblies = await apiGet('/api/assemblies?start_date=2025-01-01&end_date=2027-12-31', token);
        const montTardezinha = assemblies.filter(a => a.event_name && a.event_name.toLowerCase().includes('tardezinha da copa'));
        console.log(`\n=== MONTAGEM "TARDEZINHA DA COPA": ${montTardezinha.length} ===`);
        montTardezinha.forEach(a => {
            console.log(`ID: ${a.id} | Total: R$ ${a.total_value} | Data: ${a.created_at}`);
        });

    } catch(e) {
        console.error('Erro:', e);
    }
})();
