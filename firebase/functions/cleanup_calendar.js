const admin = require('firebase-admin');

admin.initializeApp();
const db = admin.firestore();

async function cleanup() {
    const snapshot = await db.collection('calendar_provisions').get();
    
    console.log(`Total de lancamentos encontrados: ${snapshot.size}`);
    
    const docs = [];
    snapshot.forEach(doc => {
        const data = doc.data();
        docs.push({ id: doc.id, date: data.date, withdrawal_date: data.withdrawal_date || '', description: data.description || '' });
    });

    // Mostrar todos
    docs.forEach((d, i) => {
        console.log(`${i + 1}. ID: ${d.id} | Prov: ${d.date} | Saque: ${d.withdrawal_date} | Desc: ${d.description}`);
    });

    // Agrupar por date + withdrawal_date
    const groups = {};
    docs.forEach(d => {
        const key = `${d.date}|${d.withdrawal_date}`;
        if (!groups[key]) groups[key] = [];
        groups[key].push(d);
    });

    // Deletar duplicatas, mantendo apenas o primeiro de cada grupo
    const toDelete = [];
    Object.values(groups).forEach(group => {
        for (let i = 1; i < group.length; i++) {
            toDelete.push(group[i].id);
        }
    });

    console.log(`\nMantendo ${Object.keys(groups).length} lancamento(s) unico(s)`);
    console.log(`Deletando ${toDelete.length} duplicata(s)...`);

    if (toDelete.length > 0) {
        const batch = db.batch();
        toDelete.forEach(id => {
            batch.delete(db.collection('calendar_provisions').doc(id));
        });
        await batch.commit();
    }

    console.log('Limpeza concluida!');
    
    // Verificar resultado final
    const finalSnapshot = await db.collection('calendar_provisions').get();
    console.log(`\nTotal restante: ${finalSnapshot.size}`);
    finalSnapshot.forEach(doc => {
        const data = doc.data();
        console.log(`  > ${doc.id} | Prov: ${data.date} | Saque: ${data.withdrawal_date || '-'}`);
    });

    process.exit(0);
}

cleanup().catch(err => { console.error(err); process.exit(1); });
