const db = require('./database.js');

async function check() {
    try {
        const rows = await db.all("SELECT id, event_name, total_value, loose_change, justification, is_total FROM disassemblies");
        const abre = rows.filter(r => (r.event_name || '').toUpperCase().includes('ABRE CAMPO'));
        console.log("Desmontagens ABRE CAMPO:", JSON.stringify(abre, null, 2));

        const asRows = await db.all("SELECT id, event_name, total_value, event_id FROM assemblies");
        const asAbre = asRows.filter(r => (r.event_name || '').toUpperCase().includes('ABRE CAMPO'));
        console.log("Montagens ABRE CAMPO:", JSON.stringify(asAbre, null, 2));
    } catch(e) {
        console.error(e);
    }
}
check();
