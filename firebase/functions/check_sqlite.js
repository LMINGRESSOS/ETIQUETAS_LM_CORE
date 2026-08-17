const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./database.sqlite');

db.serialize(() => {
    db.all("SELECT id, event_name, total_value, loose_change, scanned_labels FROM assemblies WHERE event_name LIKE '%capile%'", (err, rows) => {
        if (err) {
            console.error(err);
            return;
        }
        console.log(`Found ${rows.length} rows.`);
        rows.forEach(row => {
            console.log(`\nID: ${row.id}`);
            console.log(`Name: ${row.event_name}`);
            console.log(`Total Value: ${row.total_value}`);
            console.log(`Loose Change: ${row.loose_change}`);
            const labels = JSON.parse(row.scanned_labels || '[]');
            console.log(`Labels Count: ${labels.length}`);
            console.log(`Labels Array: ${row.scanned_labels.substring(0, 100)}...`);
        });
    });
});
db.close();
