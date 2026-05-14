const admin = require('firebase-admin');
const db = require('./database');

async function testQuery() {
    try {
        let sql = `
            SELECT a.*, u.username as created_by_username
            FROM assemblies a
            LEFT JOIN users u ON a.created_by = u.id
        `;
        const params = [];
        const conditions = [];

        conditions.push(`(a.client_id = ? OR a.client_id = ?)`);
        params.push("1");
        params.push(1);

        sql += ` WHERE ` + conditions.join(' AND ');
        sql += ` ORDER BY a.created_at DESC`;
        
        console.log("SQL:", sql);
        console.log("Params:", params);
        
        const assemblies = await db.all(sql, params);
        console.log(`Found ${assemblies.length} assemblies for client 1`);
        if (assemblies.length > 0) {
            console.log(assemblies[0].client_id, typeof assemblies[0].client_id);
        }
        process.exit(0);
    } catch(e) {
        console.error("Error:", e);
        process.exit(1);
    }
}
testQuery();
