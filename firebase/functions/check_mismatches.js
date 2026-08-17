const admin = require('firebase-admin');
const serviceAccount = require('../../etiqueta-lm-core-firebase-adminsdk-fbsvc-58f5bcb11a.json');
admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const db = admin.firestore();
async function run() {
    // Update ARRAIA DA COMUNIDADE
    const disRef = db.collection('disassemblies').doc('4kNearu86XbRcbNblf04');
    await disRef.update({ total_value: 6250 });
    console.log('Updated ARRAIA DA COMUNIDADE to 6250');

    // Find other mismatches (Disassembly > Assembly)
    const asms = await db.collection('assemblies').get();
    const dis = await db.collection('disassemblies').get();

    const asmMap = {};
    asms.forEach(d => {
        const data = d.data();
        if (!asmMap[data.event_name]) asmMap[data.event_name] = 0;
        asmMap[data.event_name] += (data.total_value || 0);
    });

    const disMap = {};
    const disDocs = {};
    dis.forEach(d => {
        const data = d.data();
        if (!disMap[data.event_name]) disMap[data.event_name] = 0;
        disMap[data.event_name] += (data.total_value || 0);
        
        if (!disDocs[data.event_name]) disDocs[data.event_name] = [];
        disDocs[data.event_name].push({ id: d.id, ...data });
    });

    console.log('\n--- EVENTS WHERE DISASSEMBLY > ASSEMBLY ---');
    for (let eventName in disMap) {
        if (asmMap[eventName] !== undefined) {
            if (disMap[eventName] > asmMap[eventName]) {
                console.log(`- ${eventName}: Montado=${asmMap[eventName]} | Desmontado=${disMap[eventName]}`);
                const docs = disDocs[eventName];
                docs.forEach(doc => {
                    console.log(`  > ID: ${doc.id} | Justification: ${doc.justification || 'N/A'}`);
                });
            }
        }
    }
}
run();
