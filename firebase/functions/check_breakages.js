const https = require('https');
const BASE = 'etiqueta-lm-core.web.app';

function request(method, path, body, token) {
    return new Promise((resolve, reject) => {
        const opts = { hostname: BASE, path, method, headers: { 'Content-Type': 'application/json' } };
        if (token) opts.headers['Authorization'] = 'Bearer ' + token;
        const req = https.request(opts, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => resolve({ status: res.statusCode, data }));
        });
        req.on('error', reject);
        if (body) req.write(JSON.stringify(body));
        req.end();
    });
}

async function main() {
    const loginRes = await request('POST', '/api/auth/login', { username: 'admin', password: 'admin123' });
    const token = JSON.parse(loginRes.data).token;

    // Buscar todas as montagens e desmontagens
    const [asmRes, disRes] = await Promise.all([
        request('GET', '/api/assemblies', null, token),
        request('GET', '/api/disassemblies', null, token)
    ]);
    
    const assemblies = JSON.parse(asmRes.data);
    const disassemblies = JSON.parse(disRes.data);

    // Buscar eventos "praca" de julho (recentes)
    console.log('=== TODAS AS MONTAGENS "PRACA" ===\n');
    const pracaAsm = assemblies.filter(a => (a.event_name || '').toLowerCase().includes('pra'));
    pracaAsm.forEach(a => {
        console.log('ID: ' + a.id + ' | ' + a.event_name);
        console.log('  event_id: ' + a.event_id);
        console.log('  total_value: R$ ' + (a.total_value || 0).toFixed(2));
        console.log('  created_at: ' + a.created_at);
        const labels = a.scanned_labels ? (typeof a.scanned_labels === 'string' ? JSON.parse(a.scanned_labels) : a.scanned_labels) : [];
        console.log('  labels: ' + labels.length);
        console.log('');
    });

    console.log('\n=== TODAS AS DESMONTAGENS "PRACA" ===\n');
    const pracaDis = disassemblies.filter(d => (d.event_name || '').toLowerCase().includes('pra'));
    pracaDis.forEach(d => {
        console.log('ID: ' + d.id + ' | ' + d.event_name);
        console.log('  event_id: ' + d.event_id);
        console.log('  is_total: ' + d.is_total);
        console.log('  total_value: R$ ' + (d.total_value || 0).toFixed(2));
        console.log('  justification: ' + d.justification);
        console.log('  created_at: ' + d.created_at);
        const labels = d.scanned_labels ? (typeof d.scanned_labels === 'string' ? JSON.parse(d.scanned_labels) : d.scanned_labels) : [];
        console.log('  labels: ' + labels.length);
        console.log('');
    });

    // Buscar especificamente por "3 DIA" em qualquer formato
    console.log('\n=== BUSCA POR "3 DIA" EM TUDO ===\n');
    const all3dia_asm = assemblies.filter(a => (a.event_name || '').includes('3 DIA') || (a.event_name || '').includes('3DIA'));
    const all3dia_dis = disassemblies.filter(d => (d.event_name || '').includes('3 DIA') || (d.event_name || '').includes('3DIA'));
    
    console.log('Montagens "3 DIA": ' + all3dia_asm.length);
    all3dia_asm.forEach(a => {
        console.log('  ' + a.id + ' | ' + a.event_name + ' | event_id: ' + a.event_id + ' | R$ ' + (a.total_value || 0).toFixed(2) + ' | ' + a.created_at);
    });
    
    console.log('\nDesmontagens "3 DIA": ' + all3dia_dis.length);
    all3dia_dis.forEach(d => {
        console.log('  ' + d.id + ' | ' + d.event_name + ' | event_id: ' + d.event_id + ' | is_total: ' + d.is_total + ' | R$ ' + (d.total_value || 0).toFixed(2) + ' | ' + d.created_at);
    });

    // Checar se existe match por event_id
    console.log('\n=== MATCH POR EVENT_ID ===\n');
    for (const a of all3dia_asm) {
        const matchByEventId = disassemblies.filter(d => d.event_id === a.event_id);
        const matchByName = disassemblies.filter(d => d.event_name === a.event_name);
        console.log('Montagem: ' + a.event_name + ' (event_id: ' + a.event_id + ')');
        console.log('  Match por event_id: ' + matchByEventId.length);
        matchByEventId.forEach(d => console.log('    -> ' + d.id + ' | ' + d.event_name + ' | is_total: ' + d.is_total));
        console.log('  Match por event_name: ' + matchByName.length);
        matchByName.forEach(d => console.log('    -> ' + d.id + ' | ' + d.event_name + ' | is_total: ' + d.is_total));
    }
}

main().catch(e => console.error(e));
