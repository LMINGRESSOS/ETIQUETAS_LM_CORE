const { Firestore } = require('@google-cloud/firestore');
const db = new Firestore();

async function test() {
    try {
        console.log("Fetching labels...");
        const snapshot = await db.collection('labels').get();
        console.log("Docs:", snapshot.docs.length);
    } catch (error) {
        console.error("Error:", error.message);
    }
}
test();
