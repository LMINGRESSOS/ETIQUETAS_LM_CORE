const sqlite3 = require('sqlite3').verbose();
const dbPath = 'C:\\Users\\LM CORE\\.gemini\\antigravity\\scratch\\etiqueta-core\\database.sqlite';
const db = new sqlite3.Database(dbPath);

db.all('PRAGMA table_info(disassemblies)', (err, rows) => {
    if (err) {
        console.error(err);
    } else {
        console.log("disassemblies:");
        console.log(rows.map(r => r.name).join(', '));
    }
});
db.all('PRAGMA table_info(assemblies)', (err, rows) => {
    if (err) {
        console.error(err);
    } else {
        console.log("assemblies:");
        console.log(rows.map(r => r.name).join(', '));
    }
});
