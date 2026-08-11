const db = require('./database.js');

async function fixLabel() {
    // Find assemblies that contain label 2285
    const assemblies = await db.all("SELECT id, event_name, scanned_labels FROM assemblies");
    
    let foundAssembly = null;
    for (const a of assemblies) {
        if (!a.scanned_labels) continue;
        try {
            const parsed = JSON.parse(a.scanned_labels);
            const found = parsed.find(l => {
                const id = typeof l === 'object' && l !== null ? l.id : l;
                return String(id) === '2285';
            });
            if (found) {
                foundAssembly = a;
                break;
            }
        } catch(e) {}
    }
    
    if (foundAssembly) {
        console.log(`Found label 2285 in assembly ${foundAssembly.id} with event: ${foundAssembly.event_name}`);
        await db.run('UPDATE labels SET event_name = ? WHERE id = ?', [foundAssembly.event_name, '2285']);
        console.log('Fixed label event_name!');
    } else {
        console.log('Label 2285 not found in any assembly');
    }
    
    process.exit(0);
}

fixLabel();
