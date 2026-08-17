const h = require('https');

function req(p, m, b, t) {
    return new Promise((r, reject) => {
        const rq = h.request({
            hostname: 'etiqueta-lm-core.web.app',
            method: m,
            path: p,
            headers: {
                'Content-Type': 'application/json',
                ...(t ? {'Authorization': 'Bearer ' + t} : {})
            }
        }, res => {
            let d = '';
            res.on('data', c => d += c);
            res.on('end', () => r(JSON.parse(d)));
        });
        rq.on('error', reject);
        if (b) rq.write(JSON.stringify(b));
        rq.end();
    });
}

function getVal(t) {
    t = String(t).toLowerCase();
    if (t === '2') return 200;
    if (t === '5' || t === '10') return 300;
    if (t === 'bloco') return 250;
    if (t === 'moedas' || t === 'moeda') return 50;
    if (t === 'moedas_miudas' || t === 'moedas miudas') return 10;
    return 0;
}

async function run() {
    console.log("Logando...");
    const l = await req('/api/auth/login', 'POST', { username: 'admin', password: 'admin123' });
    console.log("Buscando assemblies...");
    const a = await req('/api/assemblies', 'GET', null, l.token);
    
    let toFix = [];
    for (const x of a) {
        if (!x.scanned_labels_data) continue;
        let sum = 0;
        x.scanned_labels_data.forEach(lbl => sum += getVal(lbl.note_type));
        const loose = parseFloat(x.loose_change || 0);
        const expected = sum + loose;
        const current = parseFloat(x.total_value || 0);
        
        // Se houver troco avulso E o current for exatamente expected + loose (ou seja, somado duas vezes)
        if (loose > 0 && Math.abs(current - (expected + loose)) < 0.01) {
            console.log(`Double counted: ${x.event_name} (loose: ${loose}, current: ${current}, expected: ${expected})`);
            toFix.push({ ...x, total_value: expected });
        }
    }
    
    console.log(`Found ${toFix.length} to fix.`);
    for (const x of toFix) {
        await req('/api/assemblies/' + x.id, 'PUT', x, l.token);
        console.log(`Fixed ${x.event_name} (ID: ${x.id}) -> ${x.total_value}`);
    }
    console.log('Done');
}
run().catch(console.error);
