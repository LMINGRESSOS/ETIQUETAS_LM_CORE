async function fixArenaJuninaDisassembly() {
    const loginRes = await fetch('https://etiqueta-lm-core.web.app/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'admin123' })
    });
    if (!loginRes.ok) return;
    const { token } = await loginRes.json();

    const payload = {
        event_name: 'ARENA JUNINA - JF',
        total_value: 5035, // The correct total
        loose_change: 335, // 5035 - 4700(labels)
        scanned_labels: [
            {"code":"...","note_type":"10"} // Wait, I need the original scanned labels!
        ]
    };

    // Instead of using PUT and mocking labels, I can just fetch it first.
    const res = await fetch('https://etiqueta-lm-core.web.app/api/disassemblies', { 
        headers: { 'Authorization': `Bearer ${token}` }
    });
    const disassemblies = await res.json();
    const target = disassemblies.find(a => a.id === 532);

    if (target) {
        let scanned = JSON.parse(target.scanned_labels || '[]');
        let managerIds = [];
        try { managerIds = JSON.parse(target.manager_ids || '[]'); } catch(e) {}
        
        const updatePayload = {
            event_id: target.event_id,
            event_name: target.event_name,
            total_value: 5035,
            loose_change: 335,
            scanned_labels: scanned,
            justification: target.justification,
            is_total: target.is_total,
            manager_ids: managerIds,
            breakage_value: target.breakage_value,
            within_tolerance: target.within_tolerance
        };

        const putRes = await fetch(`https://etiqueta-lm-core.web.app/api/disassemblies/532`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(updatePayload)
        });
        
        if (putRes.ok) {
            console.log("Fixed Arena Junina disassembly!");
        } else {
            console.log("Failed:", await putRes.text());
        }
    }
}
fixArenaJuninaDisassembly();
