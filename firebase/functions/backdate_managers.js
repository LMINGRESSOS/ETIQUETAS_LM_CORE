const admin = require('firebase-admin');
const dbInstance = require('./database.js');

async function backdateManagers() {
    try {
        console.log("Starting backdate migration for manager_ids...");

        // Get all assemblies and disassemblies
        const disassembliesQuery = await dbInstance.all("SELECT id, event_id, event_name, manager_ids FROM disassemblies");
        const assembliesQuery = await dbInstance.all("SELECT id, event_id, event_name, manager_ids FROM assemblies");

        let updateCount = 0;
        let errors = 0;

        for (const d of disassembliesQuery) {
            // Find corresponding assembly
            const assembly = assembliesQuery.find(a => 
                (a.event_id && d.event_id && a.event_id === d.event_id) || 
                (a.event_name && d.event_name && a.event_name === d.event_name)
            );

            // If the assembly has manager_ids but the disassembly doesn't, we update it
            if (assembly && assembly.manager_ids) {
                let dManagerIds = [];
                try {
                    if (d.manager_ids) {
                        dManagerIds = typeof d.manager_ids === 'string' ? JSON.parse(d.manager_ids) : d.manager_ids;
                    }
                } catch(e) {}

                let aManagerIds = [];
                try {
                    if (assembly.manager_ids) {
                        aManagerIds = typeof assembly.manager_ids === 'string' ? JSON.parse(assembly.manager_ids) : assembly.manager_ids;
                    }
                } catch(e) {}

                if ((!dManagerIds || dManagerIds.length === 0) && aManagerIds.length > 0) {
                    console.log(`Updating disassembly ${d.id} with manager_ids from assembly ${assembly.id}: ${JSON.stringify(aManagerIds)}`);
                    try {
                        await dbInstance.run("UPDATE disassemblies SET manager_ids = ? WHERE id = ?", [JSON.stringify(aManagerIds), d.id]);
                        updateCount++;
                    } catch (e) {
                        console.error(`Failed to update disassembly ${d.id}:`, e);
                        errors++;
                    }
                }
            }
        }

        console.log(`Migration complete. Updated ${updateCount} disassemblies, ${errors} errors.`);
        process.exit(0);
    } catch (error) {
        console.error("Migration failed:", error);
        process.exit(1);
    }
}

backdateManagers();
