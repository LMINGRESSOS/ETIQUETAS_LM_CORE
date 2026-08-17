const admin = require('firebase-admin');
const serviceAccount = require('../../etiqueta-lm-core-firebase-adminsdk-fbsvc-58f5bcb11a.json');
admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const db = admin.firestore();

async function run() {
    console.log('\n--- CORRIGINDO MONTAGENS COM DIVERGENCIA NO BOX_DATA ---');
    const asms = await db.collection('assemblies').get();
    let fixed = 0;
    
    for (const doc of asms.docs) {
        const data = doc.data();
        if (!data.box_data) continue;
        
        try {
            const boxes = typeof data.box_data === 'string' ? JSON.parse(data.box_data) : data.box_data;
            if (!Array.isArray(boxes)) continue;
            
            let calculatedTotal = 0;
            let hasBoxSubtotal = false;
            boxes.forEach(item => {
                if (item.box !== undefined && item.subtotal !== undefined) {
                    calculatedTotal += parseFloat(item.subtotal);
                    hasBoxSubtotal = true;
                }
            });
            
            let lc = parseFloat(data.loose_change) || 0;
            calculatedTotal += lc;
            
            let recordedTotal = parseFloat(data.total_value) || 0;
            
            if (hasBoxSubtotal) {
                if (Math.abs(calculatedTotal - recordedTotal) > 1 && calculatedTotal > 0) {
                    // Fix it!
                    await doc.ref.update({ total_value: calculatedTotal });
                    console.log(`Corrigido: ${data.event_name} (ID: ${doc.id}) de ${recordedTotal} para ${calculatedTotal}`);
                    fixed++;
                }
            }
        } catch (e) {
            // ignore parse errors
        }
    }
    
    console.log(`\nFim. Foram corrigidas ${fixed} montagens.`);
}
run().catch(console.error);
