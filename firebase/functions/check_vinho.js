const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('database.sqlite');

db.all("SELECT id, event_name, total_value, scanned_labels FROM assemblies WHERE event_name LIKE '%vinho%' OR event_name LIKE '%Vinho%'", (err, rows) => {
    if (err) {
        console.error(err);
        return;
    }
    const results = rows.map(r => {
        let labels = [];
        try { labels = JSON.parse(r.scanned_labels || '[]'); } catch(e) {}
        return {
            id: r.id,
            event_name: r.event_name,
            total_value: r.total_value,
            labels_count: labels.length
        };
    });
    console.log("MONTANGENS:", JSON.stringify(results, null, 2));
});

db.all("SELECT id, event_name, total_value, scanned_labels FROM disassemblies WHERE event_name LIKE '%vinho%' OR event_name LIKE '%Vinho%'", (err, rows) => {
    if (err) {
        console.error(err);
        return;
    }
    const results = rows.map(r => {
        let labels = [];
        try { labels = JSON.parse(r.scanned_labels || '[]'); } catch(e) {}
        return {
            id: r.id,
            event_name: r.event_name,
            total_value: r.total_value,
            labels_count: labels.length
        };
    });
    console.log("DESMONTAGENS:", JSON.stringify(results, null, 2));
});
