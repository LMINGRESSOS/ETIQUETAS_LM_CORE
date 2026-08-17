const admin = require('firebase-admin');
// Initialize with default credentials
admin.initializeApp();
const db = admin.firestore();

async function checkCapile() {
    try {
        console.log("Fetching assemblies containing 'capile' (case-insensitive)...");
        const assembliesRef = db.collection('assemblies');
        const snapshot = await assembliesRef.get();
        
        const capileAssemblies = snapshot.docs.filter(doc => {
            const data = doc.data();
            return data.event_name && data.event_name.toLowerCase().includes('capile');
        });

        console.log(`Found ${capileAssemblies.length} assemblies matching 'capile'`);

        for (const doc of capileAssemblies) {
            const data = doc.data();
            console.log(`\nAssembly ID: ${doc.id}`);
            console.log(`Event Name: ${data.event_name}`);
            console.log(`Total Value: ${data.total_value}`);
            console.log(`Loose Change: ${data.loose_change || 0}`);
            
            // Check scanned labels
            const scannedLabelsStr = data.scanned_labels || '[]';
            const scannedLabelsIds = JSON.parse(scannedLabelsStr);
            console.log(`Scanned Labels Count: ${scannedLabelsIds.length}`);

            // Calculate label sum by fetching labels
            let labelSum = 0;
            const chunkSize = 30; // max 30 for 'in' queries
            for (let i = 0; i < scannedLabelsIds.length; i += chunkSize) {
                const chunk = scannedLabelsIds.slice(i, i + chunkSize);
                if (chunk.length > 0) {
                    const labelsSnap = await db.collection('labels').where('id', 'in', chunk).get();
                    labelsSnap.forEach(lDoc => {
                        const lData = lDoc.data();
                        // Assume note_type corresponds to value based on standard mapping
                        const noteType = String(lData.note_type).toLowerCase();
                        let val = 0;
                        if (noteType === '2' || noteType === 'tipo_2' || noteType === 'tipo 2') val = 200;
                        else if (noteType === '5' || noteType === 'tipo_5' || noteType === 'tipo 5') val = 500;
                        else if (noteType === '10' || noteType === 'tipo_10' || noteType === 'tipo 10') val = 1000;
                        else if (noteType === 'bloco') val = 3000;
                        else if (noteType === 'moedas') val = 100;
                        else if (noteType === 'moedas_miudas') val = 100;
                        labelSum += val;
                    });
                }
            }
            
            console.log(`Calculated Labels Sum: ${labelSum}`);
            console.log(`Total including loose change: ${labelSum + (data.loose_change || 0)}`);
        }
    } catch (error) {
        console.error("Error:", error.message);
    }
}
checkCapile();
