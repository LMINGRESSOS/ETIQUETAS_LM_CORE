const db = require('./functions/database.js');

async function test() {
    try {
        const month = '2026-04';
        const allLabels = await db.all(`
            SELECT * 
            FROM labels 
            WHERE deleted_at IS NULL 
            AND status != 'desfeita' 
            AND DATE(created_at) >= ?
        `, ['2026-04-27']);

        const sistemaCounts = {
            tipo_2: 0,
            tipo_5: 0,
            tipo_10: 0,
            tipo_bloco: 0,
            tipo_moedas: 0
        };

        allLabels.forEach(row => {
            let createdAtStr = '';
            if (row.created_at) {
                if (typeof row.created_at.toDate === 'function') {
                    createdAtStr = row.created_at.toDate().toISOString();
                } else {
                    createdAtStr = String(row.created_at);
                }
            }

            if (createdAtStr.startsWith(month)) {
                const t = String(row.note_type).toLowerCase();
                if (t === '2') sistemaCounts.tipo_2++;
                else if (t === '5') sistemaCounts.tipo_5++;
                else if (t === '10') sistemaCounts.tipo_10++;
                else if (t === 'bloco') sistemaCounts.tipo_bloco++;
                else if (t === 'moedas') sistemaCounts.tipo_moedas++;
            }
        });
        console.log("Counts:", sistemaCounts);
        console.log("Total matched:", allLabels.length);
    } catch (error) {
        console.error("Error executing logic:", error.message);
    }
}
test();
