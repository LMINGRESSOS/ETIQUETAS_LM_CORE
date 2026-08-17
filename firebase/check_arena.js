async function checkArena() {
    const loginRes = await fetch('https://etiqueta-lm-core.web.app/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'admin123' })
    });
    const { token } = await loginRes.json();

    const res = await fetch('https://etiqueta-lm-core.web.app/api/assemblies', { 
        headers: { 'Authorization': `Bearer ${token}` }
    });
    const assemblies = await res.json();
    const arena = assemblies.find(a => a.event_name && a.event_name.toLowerCase().includes('cataguases') || a.event_name.toLowerCase().includes('catagueses'));

    if (arena) {
        console.log("ID:", arena.id);
        console.log("Event Name:", arena.event_name);
        console.log("Total Value:", arena.total_value);
        console.log("Loose Change:", arena.loose_change);
        
        let labelSum = 0;
        if (arena.scanned_labels_data) {
            console.log(`Labels scanned (${arena.scanned_labels_data.length}):`);
            arena.scanned_labels_data.forEach(l => {
                let val = 0;
                let type = String(l.note_type).toLowerCase();
                if (type === '2') val = 200;
                if (type === '5' || type === '10') val = 300;
                if (type === 'bloco') val = 250;
                if (type === 'moedas' || type === 'moeda') val = 50;
                if (type === 'moedas_miudas' || type === 'moedas miudas') val = 10;
                console.log(`- Code: ${l.code}, Type: ${l.note_type}, Value: ${val}`);
                labelSum += val;
            });
            console.log("Sum of labels:", labelSum);
        }

        const logsRes = await fetch('https://etiqueta-lm-core.web.app/api/logs?entity_type=assembly&entity_id=' + arena.id, { 
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const logs = await logsRes.json();
        const arenaLogs = logs.filter(l => String(l.entity_id) === String(arena.id) && l.entity_type === 'assembly');
        console.log("Logs count:", arenaLogs.length);
        arenaLogs.forEach(l => {
            console.log(`Action: ${l.action}, Date: ${l.created_at}, Changes:`, l.changes);
        });
    } else {
        console.log("Arena Cataguases not found!");
    }
}
checkArena();
