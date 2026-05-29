const admin = require('firebase-admin');

admin.initializeApp();
const db = admin.firestore();

async function fixClientIds() {
    console.log("Starting to fix client_id types in assemblies...");
    const snapshot = await db.collection('assemblies').get();
    
    let updated = 0;
    const batch = db.batch();
    let currentBatchSize = 0;

    for (const doc of snapshot.docs) {
        const data = doc.data();
        if (data.client_id !== undefined && data.client_id !== null) {
            if (typeof data.client_id === 'number') {
                batch.update(doc.ref, { client_id: String(data.client_id) });
                updated++;
                currentBatchSize++;

                if (currentBatchSize === 500) {
                    await batch.commit();
                    currentBatchSize = 0;
                }
            }
        }
    }

    if (currentBatchSize > 0) {
        await batch.commit();
    }

    console.log(`Finished. Updated ${updated} assemblies.`);
}

fixClientIds().then(() => process.exit(0)).catch(e => {
    console.error(e);
    process.exit(1);
});
