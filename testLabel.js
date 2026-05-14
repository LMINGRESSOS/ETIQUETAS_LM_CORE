const fetch = global.fetch || require('node-fetch');
(async () => {
    try {
        const loginResp = await fetch('http://localhost:3001/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: 'admin', password: 'admin123' })
        });
        const loginData = await loginResp.json();
        const token = loginData.token;
        console.log('Token:', token);
        const labelResp = await fetch('http://localhost:3001/api/labels', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ note_type: '2', generation_datetime: '2026-01-12T12:30:00Z', room_time: null, time_matches: true, barcode_data: null })
        });
        console.log('Label status', labelResp.status);
        const body = await labelResp.text();
        console.log('Response body:', body);
    } catch (err) {
        console.error('Error:', err);
    }
})();
