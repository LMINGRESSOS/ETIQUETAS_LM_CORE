async function fixArenaTo3000() {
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
    const arena = assemblies.find(a => a.event_name && a.event_name.toLowerCase().includes('cataguases'));

    if (arena) {
        let scanned = JSON.parse(arena.scanned_labels || '[]');
        
        // Remove the 3 extra labels: 2090, 2089, 2088
        const codesToRemove = ['2090', '2089', '2088']; // We can match by code prefix
        let removedIds = [];
        
        for (const lbl of arena.scanned_labels_data) {
            if (codesToRemove.some(prefix => lbl.code.startsWith(prefix))) {
                removedIds.push(lbl.id);
            }
        }
        
        if (removedIds.length > 0) {
            console.log(`Removing labels: ${removedIds.join(', ')}`);
            scanned = scanned.filter(l => {
                const id = typeof l === 'object' ? l.id : l;
                return !removedIds.includes(id);
            });
            
            let boxData = [];
            try { boxData = JSON.parse(arena.box_data || '[]'); } catch(e) {}
            let eventParams = {};
            try { eventParams = JSON.parse(arena.event_parameters || '{}'); } catch(e) {}

            const payload = {
                event_id: arena.event_id,
                event_name: arena.event_name,
                total_value: 3000,
                loose_change: parseFloat(arena.loose_change) || 0,
                box_count: arena.box_count,
                box_data: boxData,
                scanned_labels: scanned,
                status: arena.status,
                client_id: arena.client_id,
                client_name: arena.client_name,
                event_parameters: eventParams
            };

            const putRes = await fetch(`https://etiqueta-lm-core.web.app/api/assemblies/${arena.id}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(payload)
            });
            if (putRes.ok) {
                console.log(`Successfully fixed Arena to 3000!`);
            } else {
                console.log(`Failed to fix Arena:`, await putRes.text());
            }
        } else {
            console.log("Labels not found");
        }
    }
}
fixArenaTo3000();
