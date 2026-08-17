async function fixCapileTo3000() {
    const loginRes = await fetch('https://etiqueta-lm-core.web.app/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'admin123' })
    });
    if (!loginRes.ok) return;
    const { token } = await loginRes.json();

    // Buscar Capile
    const res = await fetch('https://etiqueta-lm-core.web.app/api/assemblies', { 
        headers: { 'Authorization': `Bearer ${token}` }
    });
    const assemblies = await res.json();
    const capile = assemblies.find(a => a.event_name === 'ANIVERSARIO CAPILE');

    if (capile) {
        let scanned = JSON.parse(capile.scanned_labels || '[]');
        
        // Remove specific labels to subtract exactly 1100
        // We will remove:
        // One "2" = 200 (ID of 1132U... or just find by matching ID in scanned_labels_data)
        const toRemoveTypes = [200, 300, 300, 300]; 
        let removedIds = [];
        
        let newScannedData = [];
        let currentToRemove = [...toRemoveTypes];
        
        // In scanned_labels_data we have the mapped objects
        for (const lbl of capile.scanned_labels_data) {
            let val = 0;
            let type = String(lbl.note_type).toLowerCase();
            if (type === '2') val = 200;
            if (type === '5' || type === '10') val = 300;
            if (type === 'bloco') val = 250;
            if (type === 'moedas' || type === 'moeda') val = 50;
            if (type === 'moedas_miudas' || type === 'moedas miudas') val = 10;
            
            const removeIdx = currentToRemove.indexOf(val);
            if (removeIdx !== -1) {
                // Remove this label
                removedIds.push(lbl.id);
                currentToRemove.splice(removeIdx, 1);
            } else {
                newScannedData.push(lbl);
            }
        }
        
        if (currentToRemove.length === 0) {
            console.log(`Removing labels: ${removedIds.join(', ')}`);
            // Filter scanned
            scanned = scanned.filter(l => {
                const id = typeof l === 'object' ? l.id : l;
                return !removedIds.includes(id);
            });
            
            // Save Capile back
            let boxData = [];
            try { boxData = JSON.parse(capile.box_data || '[]'); } catch(e) {}
            let eventParams = {};
            try { eventParams = JSON.parse(capile.event_parameters || '{}'); } catch(e) {}

            const payload = {
                event_id: capile.event_id,
                event_name: capile.event_name,
                total_value: 3000,
                loose_change: parseFloat(capile.loose_change) || 0,
                box_count: capile.box_count,
                box_data: boxData,
                scanned_labels: scanned,
                status: capile.status,
                client_id: capile.client_id,
                client_name: capile.client_name,
                event_parameters: eventParams
            };

            const putRes = await fetch(`https://etiqueta-lm-core.web.app/api/assemblies/${capile.id}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(payload)
            });
            if (putRes.ok) {
                console.log(`Successfully fixed Capile to 3000!`);
            } else {
                console.log(`Failed to fix Capile:`, await putRes.text());
            }
        } else {
            console.log("Could not find exact labels to remove to match 1100");
        }
    }
}
fixCapileTo3000();
