const db = require('./database');
async function run() {
    const labels = await db.all('SELECT * FROM labels WHERE id IN (1142, 1143) OR code = "1143U4070526174647" OR code = "1142U4070526174647" OR barcode_data = "1143U4070526174647" OR barcode_data = "1142U4070526174647"');
    console.log(labels);
}
run();
