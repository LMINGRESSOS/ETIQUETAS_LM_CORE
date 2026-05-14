const db = require('./database');
setTimeout(async () => {
    try {
        await db.run("UPDATE labels SET status = 'consumida', event_name = NULL WHERE _numericId = 868");
        console.log('Updated 868');
        process.exit(0);
    } catch(e) {
        console.error(e);
        process.exit(1);
    }
}, 1000);
