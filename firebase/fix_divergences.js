async function fixDivergences() {
    const loginRes = await fetch('https://etiqueta-lm-core.web.app/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'admin123' })
    });
    if (!loginRes.ok) return;
    const { token } = await loginRes.json();

    const res = await fetch('https://etiqueta-lm-core.web.app/api/assemblies', { 
        headers: { 'Authorization': `Bearer ${token}` }
    });
    const assemblies = await res.json();
    
    for (const a of assemblies) {
        let labelSum = 0;
        if (a.scanned_labels_data) {
            a.scanned_labels_data.forEach(l => {
                let val = 0;
                let type = String(l.note_type).toLowerCase();
                if (type === '2') val = 200;
                if (type === '5' || type === '10') val = 300;
                if (type === 'bloco') val = 250;
                if (type === 'moedas' || type === 'moeda') val = 50;
                if (type === 'moedas_miudas' || type === 'moedas miudas') val = 10;
                labelSum += val;
            });
        }
        const expectedTotal = labelSum + (parseFloat(a.loose_change) || 0);
        if (expectedTotal !== parseFloat(a.total_value)) {
            console.log(`Fixing "${a.event_name}" (ID ${a.id}): from ${a.total_value} to ${expectedTotal}`);
            
            let scanned = [];
            try { scanned = JSON.parse(a.scanned_labels || '[]'); } catch(e) {}
            let boxData = [];
            try { boxData = JSON.parse(a.box_data || '[]'); } catch(e) {}
            let eventParams = {};
            try { eventParams = JSON.parse(a.event_parameters || '{}'); } catch(e) {}

            const payload = {
                event_id: a.event_id,
                event_name: a.event_name,
                total_value: expectedTotal,
                loose_change: parseFloat(a.loose_change) || 0,
                box_count: a.box_count,
                box_data: boxData,
                scanned_labels: scanned,
                status: a.status,
                client_id: a.client_id,
                client_name: a.client_name,
                event_parameters: eventParams
            };

            const putRes = await fetch(`https://etiqueta-lm-core.web.app/api/assemblies/${a.id}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(payload)
            });
            if (putRes.ok) {
                console.log(`Successfully fixed ID ${a.id}`);
            } else {
                console.log(`Failed to fix ID ${a.id}:`, await putRes.text());
            }
        }
    }
}
fixDivergences();
