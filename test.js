const db = require('./database');
(async () => {
    try {
        const labels = await db.all(`
            SELECT l.*, u.username as created_by_username, du.username as deleted_by_username, a.created_at as assembly_date 
            FROM labels l 
            JOIN users u ON l.created_by = u.id 
            LEFT JOIN users du ON l.deleted_by = du.id 
            LEFT JOIN (SELECT event_name, MAX(created_at) as created_at FROM assemblies GROUP BY event_name) a ON l.event_name = a.event_name 
            WHERE 1=1 
              AND (l.source = 'desmontagem' OR l.event_name IS NOT NULL OR l.source IS NULL) 
              AND l.deleted_at IS NULL
        `);
        console.log('Total labels returned:', labels.length);
        console.log('Sample labels with event_name:', labels.filter(l => l.event_name).slice(0, 2));
    } catch (e) {
        console.error('Query failed:', e);
    }
})();
