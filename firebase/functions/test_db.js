const db = require('./database');
async function run() {
    try {
        console.log("=== Logs ===");
        const logs = await db.all("SELECT * FROM audit_logs WHERE entity_type='disassembly' AND changes LIKE '%cavalgada 3 dia%'");
        console.log(JSON.stringify(logs, null, 2));

        console.log("=== Disassemblies ===");
        const disassemblies = await db.all("SELECT id, event_name, total_value, loose_change, scanned_labels FROM disassemblies WHERE event_name LIKE '%cavalgada 3 dia%'");
        for (const d of disassemblies) {
            console.log(`ID: ${d.id}, Name: ${d.event_name}, Total: ${d.total_value}, Loose: ${d.loose_change}`);
            const labels = JSON.parse(d.scanned_labels || '[]');
            console.log(`Labels count: ${labels.length}`);
        }
        process.exit(0);
    } catch(e) {
        console.error(e);
        process.exit(1);
    }
}
run();
