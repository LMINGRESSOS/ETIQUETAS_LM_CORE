const admin = require('firebase-admin');
admin.initializeApp();
const db = admin.firestore();

function getLabelValue(type) {
    if (!type) return 0;
    type = String(type).toLowerCase();
    if (type === '2') return 200;
    if (type === '5' || type === '10') return 300;
    if (type === 'bloco') return 250;
    if (type === 'moedas' || type === 'moeda') return 50;
    if (type === 'moedas_miudas' || type === 'moedas miudas') return 10;
    return 0;
}

async function checkAll() {
    console.log("Fetching all assemblies from Firestore...");
    const snapshot = await db.collection('assemblies').get();
    let broken = [];
    
    for (const doc of snapshot.docs) {
        const a = doc.data();
        let labels = [];
        try { labels = JSON.parse(a.scanned_labels || '[]'); } catch(e) {}
        
        let labelsSum = 0;
        // Check using scanned_labels_data to get accurate note_type if possible
        if (a.scanned_labels_data && a.scanned_labels_data.length > 0) {
            a.scanned_labels_data.forEach(lbl => {
                labelsSum += getLabelValue(lbl.note_type);
            });
        } else {
            // Usually if there's no scanned_labels_data, we assume type 10 for old records?
            // Actually, we can fetch from labels collection, but for now we just skip or assume 300 if type is unknown.
            labels.forEach(lbl => {
                // If it's a simple array of IDs, we can't easily know the type without joining.
                // But most new records have scanned_labels_data.
                labelsSum += 300; // Assumption for old
            });
        }
        
        const loose = parseFloat(a.loose_change || 0);
        const expectedTotal = labelsSum + loose;
        const currentTotal = parseFloat(a.total_value || 0);
        
        if (expectedTotal !== currentTotal && a.scanned_labels_data) {
            broken.push({
                id: doc.id,
                event_name: a.event_name,
                labelsSum,
                loose_change: loose,
                expectedTotal,
                currentTotal
            });
        }
    }
    
    console.log(`Found ${broken.length} assemblies with discrepancies:`);
    console.log(JSON.stringify(broken, null, 2));
}

checkAll().catch(console.error);
