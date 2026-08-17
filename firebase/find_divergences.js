async function findDivergences() {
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
    
    let divergentCount = 0;
    assemblies.forEach(a => {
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
            console.log(`Mismatch in "${a.event_name}" (ID ${a.id}): DB total_value=${a.total_value}, Labels+LC=${expectedTotal}`);
            divergentCount++;
        }
    });
    console.log(`Total divergent assemblies: ${divergentCount}`);
}
findDivergences();
