const db = require('./database.js');
async function run() {
    const asms = await db.all('SELECT id, event_name, status, scanned_labels FROM assemblies LIMIT 50');
    console.log("Assemblies:");
    asms.forEach(a => {
        const hasLabels = a.scanned_labels && a.scanned_labels !== '{}' && a.scanned_labels !== '[]';
        console.log(`ID: ${a.id} | Name: ${a.event_name} | Status: ${a.status} | HasLabels: ${hasLabels}`);
    });

    const dis = await db.all('SELECT id, event_name, status, scanned_labels FROM disassemblies LIMIT 50');
    console.log("\nDisassemblies:");
    dis.forEach(d => {
        const hasLabels = d.scanned_labels && d.scanned_labels !== '{}' && d.scanned_labels !== '[]';
        console.log(`ID: ${d.id} | Name: ${d.event_name} | Status: ${d.status} | HasLabels: ${hasLabels}`);
    });
}
run().catch(console.error);