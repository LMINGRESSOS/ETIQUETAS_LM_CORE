const admin = require('firebase-admin');
const firestore = admin.initializeApp().firestore();
const db = require('./database'); // Wrapper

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

async function run() {
    try {
        console.log("Baixando montagens e labels do DB via wrapper...");
        const assemblies = await db.all('SELECT * FROM assemblies');
        const labels = await db.all('SELECT id, note_type FROM labels');
        const labelMap = {};
        labels.forEach(l => labelMap[Number(l.id)] = l.note_type);
        
        let fixedCount = 0;

        for (let a of assemblies) {
            // Pular as de evento CAVIL pq estão corretas manualmente
            if (a.event_name && a.event_name.includes('CAVIL')) continue;
            
            let scannedData = [];
            try { scannedData = JSON.parse(a.scanned_labels); } catch(e) {}
            
            if (a.event_name === '1 ANO COMITIVA') {
                // Remover o 1004 se existir
                const newScanned = scannedData.filter(lbl => {
                    const id = typeof lbl === 'object' ? lbl.id : lbl;
                    return Number(id) !== 1004;
                });
                
                // Recalcular
                let newCalc = 0;
                newScanned.forEach(lbl => {
                    const id = typeof lbl === 'object' ? lbl.id : lbl;
                    const type = typeof lbl === 'object' && lbl.note_type ? lbl.note_type : labelMap[id];
                    newCalc += getLabelValue(type);
                });
                newCalc += parseFloat(a.loose_change || 0);
                
                console.log(`Fixing 1 ANO COMITIVA: current=${a.total_value} calc=${newCalc} (should be 4450)`);
                await db.run('UPDATE assemblies SET total_value = ?, scanned_labels = ? WHERE id = ?', [newCalc, JSON.stringify(newScanned), a.id]);
                fixedCount++;
                continue;
            }
            
            // Recalcular outros
            if (!scannedData || scannedData.length === 0) continue;
            
            let calculatedTotal = 0;
            scannedData.forEach(lbl => {
                const id = typeof lbl === 'object' ? lbl.id : lbl;
                const type = typeof lbl === 'object' && lbl.note_type ? lbl.note_type : labelMap[id];
                calculatedTotal += getLabelValue(type);
            });
            calculatedTotal += parseFloat(a.loose_change || 0);
            
            const currentTotal = parseFloat(a.total_value || 0);
            
            if (calculatedTotal !== currentTotal) {
                console.log(`Fixing ${a.event_name}: current=${currentTotal} -> new=${calculatedTotal}`);
                await db.run('UPDATE assemblies SET total_value = ? WHERE id = ?', [calculatedTotal, a.id]);
                fixedCount++;
            }
        }
        
        console.log(`Finalizado. ${fixedCount} montagens corrigidas.`);
        process.exit(0);
        
    } catch(e) {
        console.error(e);
        process.exit(1);
    }
}
run();
