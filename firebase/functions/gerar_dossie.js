const https = require('https');
const fs = require('fs');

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
        console.log("Baixando dados...");
        const loginRes = await apiRequest('/auth/login', 'POST', { username: 'admin', password: 'admin123' });
        const token = loginRes.token;

        const labelsRaw = await apiRequest('/labels', 'GET', null, token);
        const labelsMap = {};
        labelsRaw.forEach(l => labelsMap[Number(l.id)] = l);

        const assemblies = await apiRequest('/assemblies', 'GET', null, token);
        const disassemblies = await apiRequest('/disassemblies', 'GET', null, token);

        const report = [];

        for (let d of disassemblies) {
            // Usa event_id preferencialmente para evitar conflitos de nomes iguais
            let a;
            if (d.event_id) {
                a = assemblies.find(x => x.event_id === d.event_id);
            }
            if (!a && d.event_name) {
                a = assemblies.find(x => x.event_name === d.event_name);
            }
            
            if (!a) continue;

            const aTotal = parseFloat(a.total_value || 0);
            const dTotal = parseFloat(d.actual_value !== undefined ? d.actual_value : d.total_value || 0);
            const dExpected = parseFloat(d.expected_value || 0);
            const diff = dTotal - dExpected;

            if (Math.abs(diff) > 0) {
                let aLabels = a.scanned_labels_data || [];
                let dLabels = [];
                try { dLabels = JSON.parse(d.scanned_labels) || []; } catch(e){}

                const aIds = aLabels.map(l => Number(l.id));
                const dIds = dLabels.map(l => typeof l === 'object' ? Number(l.id) : Number(l));

                const aSet = new Set(aIds);
                const dSet = new Set(dIds);

                const missingInD = aIds.filter(id => !dSet.has(id));
                const extraInD = dIds.filter(id => !aSet.has(id));

                let missingDetails = missingInD.map(id => {
                    const l = labelsMap[id] || { status: 'DELETADA', note_type: '?', event_name: '?' };
                    return { id, type: l.note_type, value: getLabelValue(l.note_type), current_status: l.status, current_event: l.event_name };
                });

                let extraDetails = extraInD.map(id => {
                    const l = labelsMap[id] || { status: 'DELETADA', note_type: '?', event_name: '?' };
                    return { id, type: l.note_type, value: getLabelValue(l.note_type), current_status: l.status, current_event: l.event_name };
                });

                report.push({
                    event_name: d.event_name,
                    event_id: d.event_id,
                    event_date: d.created_at || a.created_at || null,
                    montagem_id: a.id,
                    desmontagem_id: d.id,
                    montagem_total: aTotal,
                    desmontagem_expected: dExpected,
                    desmontagem_actual: dTotal,
                    difference: diff,
                    missing_in_desmontagem: missingDetails,
                    extra_in_desmontagem: extraDetails,
                    justification: d.justification
                });
            }
        }

        fs.writeFileSync('dossie_raw.json', JSON.stringify(report, null, 2));
        console.log(`Relatório salvo com ${report.length} divergências.`);
    } catch(e) { console.error(e); }
}
run();
