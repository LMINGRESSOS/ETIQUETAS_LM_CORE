const db = require('./database');
async function fix() {
    try {
        await db.run(`ALTER TABLE labels ADD COLUMN source TEXT DEFAULT 'etiqueta'`);
        console.log('Added column source');
    } catch(e) {
        if(e.message.includes('duplicate column')) {
            console.log('Column already exists');
        } else {
            console.error(e);
        }
    }
}
fix();
