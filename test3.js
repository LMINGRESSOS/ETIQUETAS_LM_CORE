const db = require('./database');
(async () => {
    try {
        const assemblies = await db.all('SELECT event_name, DATE(created_at) as c_date FROM assemblies ORDER BY created_at DESC LIMIT 10');
        console.log('Assemblies dates:', assemblies);
    } catch (e) {}
})();
