async function fetchCapileLogs() {
    const loginRes = await fetch('https://etiqueta-lm-core.web.app/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'admin123' })
    });
    const { token } = await loginRes.json();

    const res = await fetch('https://etiqueta-lm-core.web.app/api/logs', { 
        headers: { 'Authorization': `Bearer ${token}` }
    });
    const logs = await res.json();
    const capileLogs = logs.filter(l => String(l.entity_id) === '47' && l.entity_type === 'assembly');
    console.log("Capile Logs:", capileLogs.length);
    capileLogs.forEach(l => {
        console.log(`Action: ${l.action}, Date: ${l.created_at}`);
        console.log(`Changes:`, l.changes);
    });
}
fetchCapileLogs();
