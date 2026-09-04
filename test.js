const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('firebase/data/database.sqlite');
db.all('SELECT id, event_name, event_id, status, created_at, event_parameters FROM assemblies WHERE event_name LIKE \'%VIJAZZ%\'', [], (err, rows) => {
    if(err) console.error(err);
    else console.log(JSON.stringify(rows, null, 2));
});
