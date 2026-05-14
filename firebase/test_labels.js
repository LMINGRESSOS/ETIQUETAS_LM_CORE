const db = require('./functions/database.js');

async function test() {
    try {
        const labels = await db.all("SELECT * FROM labels WHERE deleted_at IS NULL");
        console.log("Total labels active:", labels.length);
        if (labels.length > 0) {
            console.log("First label:");
            console.log("note_type:", labels[0].note_type);
            console.log("created_at:", labels[0].created_at);
            console.log("generation_datetime:", labels[0].generation_datetime);
            if (labels[0].created_at) {
                console.log("created_at type:", typeof labels[0].created_at);
                if (labels[0].created_at.toDate) {
                    console.log("created_at.toDate():", labels[0].created_at.toDate());
                }
            }
        }
    } catch (error) {
        console.error(error);
    }
}
test();
