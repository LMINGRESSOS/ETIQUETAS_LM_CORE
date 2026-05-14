const db = require('./functions/database.js');

async function test() {
    try {
        const labels = await db.all("SELECT * FROM labels WHERE deleted_at IS NULL AND status != 'desfeita' AND DATE(created_at) >= ?", ['2026-04-27']);
        console.log("Total labels active:", labels.length);
        if (labels.length > 0) {
            console.log("First label:");
            console.log("note_type:", labels[0].note_type);
            console.log("created_at:", labels[0].created_at);
        }
    } catch (error) {
        console.error(error);
    }
}
test();
