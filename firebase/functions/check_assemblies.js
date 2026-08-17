const admin = require('firebase-admin');
const serviceAccount = require('../../etiqueta-lm-core-firebase-adminsdk-fbsvc-58f5bcb11a.json');
admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const db = admin.firestore();

async function run() {
    // FIX TERRA FELIZ
    await db.collection('assemblies').doc('kE7ICvXg3yyxkPUoVHZ9').update({ total_value: 6350 });
    console.log('Fixed TERRA FELIZ assembly total_value to 6350');

    console.log('\n--- VERIFICANDO OUTRAS MONTAGENS COM DIVERGENCIA NO BOX_DATA ---');
    const asms = await db.collection('assemblies').get();
    let issues = 0;
    
    asms.forEach(doc => {
        const data = doc.data();
        if (!data.box_data) return;
        
        try {
            const boxes = typeof data.box_data === 'string' ? JSON.parse(data.box_data) : data.box_data;
            if (!Array.isArray(boxes)) return;
            
            // Somar apenas os subtotais das caixas (eles têm a chave 'box' e 'subtotal')
            let calculatedTotal = 0;
            let hasBoxSubtotal = false;
            boxes.forEach(item => {
                if (item.box !== undefined && item.subtotal !== undefined) {
                    calculatedTotal += parseFloat(item.subtotal);
                    hasBoxSubtotal = true;
                }
            });
            
            // O valor total gravado (ajustado com loose_change)
            let recordedTotal = parseFloat(data.total_value) || 0;
            
            // Só compara se achamos subtotais no box_data
            if (hasBoxSubtotal) {
                // A diferença não pode ser superior a 1 real (para arredondamentos)
                if (Math.abs(calculatedTotal - recordedTotal) > 1 && calculatedTotal > 0) {
                    console.log(`Divergencia em: ${data.event_name} (ID: ${doc.id})`);
                    console.log(`  -> Total Gravado: ${recordedTotal}`);
                    console.log(`  -> Soma das Caixas (Real): ${calculatedTotal}`);
                    issues++;
                }
            }
        } catch (e) {
            // ignore parse errors
        }
    });
    
    if (issues === 0) {
        console.log('Nenhuma outra divergencia encontrada no box_data das montagens.');
    } else {
        console.log(`Encontradas ${issues} montagens com erro no Total gravado.`);
    }
}
run();
