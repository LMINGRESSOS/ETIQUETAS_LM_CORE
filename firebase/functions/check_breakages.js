// Script para logar via JWT e consultar dados de quebra
const https = require('https');

const BASE = 'etiqueta-lm-core.web.app';

function request(method, path, body, token) {
    return new Promise((resolve, reject) => {
        const opts = {
            hostname: BASE,
            path: path,
            method: method,
            headers: { 'Content-Type': 'application/json' }
        };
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
    console.log('Fazendo login...');
    const loginRes = await request('POST', '/api/auth/login', { username: 'admin', password: 'admin123' });
    
    if (loginRes.status !== 200) {
        console.log('Login falhou:', loginRes.status, loginRes.data);
        return;
    }
    
    const loginData = JSON.parse(loginRes.data);
    const token = loginData.token;
    console.log('Login OK.');
    
    // Buscar stats do blacklist
    console.log('\nBuscando stats...');
    const statsRes = await request('GET', '/api/blacklist/stats', null, token);
    
    if (statsRes.status !== 200) {
        console.log('Erro ao buscar stats:', statsRes.status, statsRes.data);
        return;
    }
    
    const stats = JSON.parse(statsRes.data);
    console.log('Total gerentes:', stats.length);
    
    // Analisar cada evento nos stats
    console.log('\n=== EVENTOS COM QUEBRA ===\n');
    let totalEvents = 0;
    let eventsWithBreakage = 0;
    let toleratedCount = 0;
    let exceededCount = 0;
    
    for (const s of stats) {
        if (!s.events) continue;
        for (const e of s.events) {
            totalEvents++;
            if (e.breakage_value > 0) {
                eventsWithBreakage++;
                const tolerance = e.total_enviado * 0.0025;
                const isWithin = e.breakage_value <= tolerance;
                
                if (isWithin) toleratedCount++;
                else exceededCount++;
                
                console.log('Gerente: ' + s.manager_name);
                console.log('  Evento: ' + e.event_name);
                console.log('  Montado: R$ ' + (e.total_enviado || 0).toFixed(2));
                console.log('  Desmontado: R$ ' + (e.total_desmontado || 0).toFixed(2));
                console.log('  Quebra: R$ ' + e.breakage_value.toFixed(2));
                console.log('  Tolerancia (0.25%): R$ ' + tolerance.toFixed(2));
                console.log('  within_tolerance (API): ' + e.within_tolerance);
                console.log('  Classificacao: ' + (isWithin ? 'TOLERADA' : 'EXCEDEU'));
                console.log('');
            }
        }
    }
    
    console.log('=== RESUMO ===');
    console.log('Total eventos analisados: ' + totalEvents);
    console.log('Eventos com quebra: ' + eventsWithBreakage);
    console.log('Toleradas (<=0.25%): ' + toleratedCount);
    console.log('Excederam (>0.25%): ' + exceededCount);
    
    // Stats por gerente
    console.log('\n=== STATS POR GERENTE ===');
    for (const s of stats) {
        if (s.breakages_count > 0 || (s.tolerated_breakages_count || 0) > 0) {
            console.log(s.manager_name + ':');
            console.log('  Quebras: ' + s.breakages_count + ' (R$ ' + (s.total_breakage_value || 0).toFixed(2) + ')');
            console.log('  Toleradas: ' + (s.tolerated_breakages_count || 0) + ' (R$ ' + (s.total_tolerated_value || 0).toFixed(2) + ')');
        }
    }
}

main().catch(e => console.error(e));
