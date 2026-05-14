const fetch = (...args) => import('node-fetch').then(({ default: fetch }) => fetch(...args));
(async () => {
    try {
        const loginRes = await fetch('http://localhost:3001/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: 'admin', password: 'admin123' })
        });
        const loginData = await loginRes.json();
        const token = loginData.token;
        console.log('TOKEN', token);
        const labelPayload = {
            note_type: '2',
            generation_datetime: new Date().toISOString().slice(0, 16),
            time_matches: true,
            barcode_data: '123456'
        };
        const createRes = await fetch('http://localhost:3001/api/labels', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify(labelPayload)
        });
        const createData = await createRes.json();
        console.log('CREATE', createData);
        const labelId = createData.labelId;
        const getRes = await fetch(`http://localhost:3001/api/labels/${labelId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const label = await getRes.json();
        console.log('LABEL', label);
    } catch (err) {
        console.error('Error during test:', err);
    }
})();
