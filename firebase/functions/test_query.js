const dbInstance = require('./database');

async function query() {
    const snapshot = await dbInstance.db.collection('disassemblies').get();
    let count = 0;
    snapshot.forEach(doc => {
        const data = doc.data();
        if (data.event_name && data.event_name.toLowerCase().includes('funn')) {
            console.log(`ID: ${doc.id}, Event: ${data.event_name}, is_pending: ${data.is_pending}, status: ${data.status}`);
            count++;
        }
    });
    console.log(`Total found: ${count}`);
    process.exit(0);
}

query();
