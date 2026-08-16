const db = require('./database'); // This uses the Firestore wrapper!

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
        console.log("Conectando ao Firestore via wrapper db...");
        
        // Buscar todos os IDs válidos
        const labels = await db.all('SELECT id FROM labels');
        const validLabelIds = new Set(labels.map(l => Number(l.id)));
        
        const assemblies = await db.all('SELECT * FROM assemblies');
        
        let anomalies = [];
        
        for (let a of assemblies) {
            if (!a.scanned_labels) continue;
            
            let scannedData = [];
            try {
                scannedData = JSON.parse(a.scanned_labels);
            } catch(e) { continue; }
            
            let missingLabels = [];
            let missingValue = 0;
            let validLabelsData = [];
            
            scannedData.forEach(lbl => {
                const id = Number(typeof lbl === 'object' ? lbl.id : lbl);
                // For "1 ANO COMITIVA", we forcefully remove 1001 and 1002 as requested by user
                if (a.event_name === '1 ANO COMITIVA' && (id === 1001 || id === 1002)) {
                    missingLabels.push(id);
                    missingValue += getLabelValue(lbl.note_type);
                    return; // skip keeping it
                }
                
                if (!validLabelIds.has(id)) {
                    missingLabels.push(id);
                    missingValue += getLabelValue(lbl.note_type);
                } else {
                    validLabelsData.push(lbl);
                }
            });
            
            if (missingLabels.length > 0) {
                anomalies.push({
                    id: a.id,
                    event_name: a.event_name,
                    missingLabels: missingLabels,
                    valueToDeduct: missingValue,
                    validLabelsData: validLabelsData,
                    current_total: a.total_value
                });
            }
        }
        
        console.log(`Encontradas ${anomalies.length} montagens para corrigir.`);
        
        for (let anomaly of anomalies) {
            let newTotal = parseFloat(anomaly.current_total) - anomaly.valueToDeduct;
            if (newTotal < 0) newTotal = 0;
            
            const newLabelsJson = JSON.stringify(anomaly.validLabelsData);
            
            console.log(`[Correção] Montagem ${anomaly.id} (${anomaly.event_name}):`);
            console.log(`  - Removendo etiquetas: ${anomaly.missingLabels.join(', ')}`);
            console.log(`  - Novo Total: ${anomaly.current_total} -> ${newTotal}\n`);
            
            await db.run('UPDATE assemblies SET total_value = ?, scanned_labels = ? WHERE id = ?', [newTotal, newLabelsJson, anomaly.id]);
        }
        
        console.log('Correções aplicadas com sucesso!');
        process.exit(0);
        
    } catch(e) {
        console.error("Erro:", e);
        process.exit(1);
    }
}

run();
