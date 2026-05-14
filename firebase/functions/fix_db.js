const admin = require('firebase-admin');
const serviceAccount = require('./serviceAccountKey.json'); // Might exist?
admin.initializeApp();

async function fixTypes() {
    try {
        const db = admin.firestore();
        const snapshot = await db.collection('assemblies').get();
        let updated = 0;
        
        const batch = db.batch();
        
        snapshot.forEach(doc => {
            const data = doc.data();
            if (data.client_id !== undefined && data.client_id !== null && typeof data.client_id === 'string') {
                const num = parseInt(data.client_id, 10);
                if (!isNaN(num)) {
                    batch.update(doc.ref, { client_id: num });
                    updated++;
                }
            }
        });
        
        if (updated > 0) {
            await batch.commit();
            console.log(`Updated ${updated} assemblies`);
        } else {
            console.log("No assemblies needed fixing");
        }
        process.exit(0);
    } catch(e) {
        console.error(e);
        process.exit(1);
    }
}
fixTypes();
