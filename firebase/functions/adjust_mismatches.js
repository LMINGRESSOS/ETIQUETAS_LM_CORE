const admin = require('firebase-admin');
const serviceAccount = require('../../etiqueta-lm-core-firebase-adminsdk-fbsvc-58f5bcb11a.json');
admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const db = admin.firestore();

async function run() {
    const asms = await db.collection('assemblies').get();
    const dis = await db.collection('disassemblies').get();

    const asmMap = {};
    asms.forEach(d => {
        const data = d.data();
        if (!data.event_name) return;
        if (!asmMap[data.event_name]) asmMap[data.event_name] = 0;
        asmMap[data.event_name] += (data.total_value || 0);
    });

    const disMap = {};
    const disDocs = {};
    dis.forEach(d => {
        const data = d.data();
        if (!data.event_name) return;
        if (!disMap[data.event_name]) disMap[data.event_name] = 0;
        disMap[data.event_name] += (data.total_value || 0);
        
        if (!disDocs[data.event_name]) disDocs[data.event_name] = [];
        disDocs[data.event_name].push({ id: d.id, ref: d.ref, ...data });
    });

    let updatedCount = 0;

    for (let eventName in disMap) {
        if (asmMap[eventName] !== undefined) {
            const asmTotal = asmMap[eventName];
            const disTotal = disMap[eventName];
            
            if (disTotal > asmTotal) {
                // Must adjust down
                const diff = disTotal - asmTotal;
                const docs = disDocs[eventName];
                
                // Find target doc: preferably one with bug justification
                let targetDoc = docs.find(d => 
                    d.justification && (
                        d.justification.toLowerCase().includes('bug') || 
                        d.justification.toLowerCase().includes('script')
                    )
                );
                
                // fallback to first doc
                if (!targetDoc) targetDoc = docs[0];
                
                const newVal = (targetDoc.total_value || 0) - diff;
                
                await targetDoc.ref.update({ total_value: newVal });
                console.log(`Adjusted ${eventName}: Doc ${targetDoc.id} total_value from ${targetDoc.total_value} to ${newVal}.`);
                updatedCount++;
            }
        }
    }
    
    console.log(`\nFinished! Adjusted ${updatedCount} events to match their Montagem totals.`);
}

run().catch(console.error);
