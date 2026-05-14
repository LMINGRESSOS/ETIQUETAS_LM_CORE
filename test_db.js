const admin = require('firebase-admin');

async function test() {
    try {
        const db = require('./firebase/functions/database');
        const rows = await db.all("SELECT id, client_id, event_name FROM assemblies ORDER BY created_at DESC LIMIT 5");
        console.log(rows);
        process.exit(0);
    } catch(e) {
        console.error(e);
        process.exit(1);
    }
}
test();
