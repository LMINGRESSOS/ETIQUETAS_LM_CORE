const admin = require('firebase-admin');
admin.initializeApp();
const db = admin.firestore();

async function fix() {
    const snapshot = await db.collection('assemblies').get();
    let fixed = 0;
    for (const doc of snapshot.docs) {
        const a = doc.data();
        if (a.event_name === 'FETIVAL DO VINHO') {
            const labels = JSON.parse(a.scanned_labels || '[]');
            // All labels are type 10 = 300
            const labelsTotal = labels.length * 300;
            const loose = parseFloat(a.loose_change || 0);
            const total = labelsTotal + loose;
            if (parseFloat(a.total_value) !== total) {
                console.log(`Fixing ${a.event_name} (${doc.id}): ${a.total_value} -> ${total}`);
                await doc.ref.update({ total_value: total });
                fixed++;
            }
        }
    }
    console.log(`Fixed ${fixed} assemblies.`);
}
fix().catch(console.error);
