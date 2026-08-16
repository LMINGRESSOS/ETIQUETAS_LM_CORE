const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('etiqueta-core/firebase/functions/database.sqlite');
db.all("SELECT id, event_name, total_value, loose_change FROM disassemblies WHERE event_name LIKE '%ABRE CAMPO%'", [], (err, rows) => {
    if (err) console.error(err);
    console.log("Desmontagens ABRE CAMPO:", rows);
});
db.all("SELECT id, event_name, total_value FROM assemblies WHERE event_name LIKE '%ABRE CAMPO%'", [], (err, rows) => {
    if (err) console.error(err);
    console.log("Montagens ABRE CAMPO:", rows);
});
