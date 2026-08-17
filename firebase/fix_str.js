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

async function run() {
    const l = await req('/api/auth/login', 'POST', {username:'admin',password:'admin123'});
    const a = await req('/api/assemblies', 'GET', null, l.token);
    
    let toFix = [];
    for (const x of a) {
        if (typeof x.event_parameters === 'string' && x.event_parameters.startsWith('"')) {
            try {
                let parsed = JSON.parse(x.event_parameters);
                if (typeof parsed === 'string') {
                    x.event_parameters = JSON.parse(parsed);
                } else {
                    x.event_parameters = parsed;
                }
                // Try parsing scanned_labels if it's double stringified
                if (typeof x.scanned_labels === 'string' && x.scanned_labels.startsWith('"')) {
                    x.scanned_labels = JSON.parse(JSON.parse(x.scanned_labels));
                }
                if (typeof x.box_data === 'string' && x.box_data.startsWith('"')) {
                    x.box_data = JSON.parse(JSON.parse(x.box_data));
                }
                toFix.push(x);
            } catch(e) {
                console.error('Failed to parse for', x.event_name, e);
            }
        }
    }
    
    console.log(`Found ${toFix.length} to fix.`);
    for (const x of toFix) {
        await req('/api/assemblies/'+x.id, 'PUT', x, l.token);
        console.log('Fixed double-string for ' + x.event_name);
    }
    console.log('Done');
}
run().catch(console.error);
