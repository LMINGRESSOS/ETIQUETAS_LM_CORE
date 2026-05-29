const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('firebase/functions/database.sqlite');
db.all("SELECT id, event_name, status, created_at FROM assemblies WHERE event_name LIKE '%funn%';", [], (err, rows) => {
    if (err) throw err;
    console.table(rows);
});
