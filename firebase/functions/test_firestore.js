const admin = require('firebase-admin');
admin.initializeApp({ projectId: 'etiqueta-lm-core' });
const db = admin.firestore();
async function run() {
    const snapshot = await db.collection('assemblies').where('event_name', '==', 'VIJAZZ BLUES 1º DIA').get();
    snapshot.forEach(doc => {
        const data = doc.data();
        console.log({ id: doc.id, created_at: data.created_at, status: data.status });
    });
}
run();
