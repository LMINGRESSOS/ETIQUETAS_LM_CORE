const fs = require('fs');
const path = './firebase/functions/routes/labels.routes.js';
let content = fs.readFileSync(path, 'utf8');

// 1. Revert SQL
const target1 = `        let sql = \`
      SELECT l.*, u.username as created_by_username,
             du.username as deleted_by_username,
             a.created_at as assembly_date
      FROM labels l 
      JOIN users u ON l.created_by = u.id 
      LEFT JOIN users du ON l.deleted_by = du.id
      LEFT JOIN (SELECT event_name, MAX(created_at) as created_at FROM assemblies GROUP BY event_name) a 
        ON l.event_name = a.event_name
      WHERE 1=1
    \`;`;
const replacement1 = `        let sql = \`
      SELECT l.*, u.username as created_by_username,
             du.username as deleted_by_username
      FROM labels l 
      JOIN users u ON l.created_by = u.id 
      LEFT JOIN users du ON l.deleted_by = du.id
      WHERE 1=1
    \`;`;
if(content.includes(target1)) content = content.replace(target1, replacement1);

// 2. Revert Date Filters logic
const target2 = `        if (start_date) {
            if (view === 'desmontagem') {
                sql += ' AND DATE(COALESCE(a.created_at, l.generation_datetime)) >= DATE(?)';
            } else {
                sql += ' AND DATE(l.generation_datetime) >= DATE(?)';
            }
            params.push(start_date);
        }

        if (end_date) {
            if (view === 'desmontagem') {
                sql += ' AND DATE(COALESCE(a.created_at, l.generation_datetime)) <= DATE(?)';
            } else {
                sql += ' AND DATE(l.generation_datetime) <= DATE(?)';
            }
            params.push(end_date);
        }`;
const replacement2 = `        if (start_date && view !== 'desmontagem') {
            sql += ' AND DATE(l.generation_datetime) >= DATE(?)';
            params.push(start_date);
        }

        if (end_date && view !== 'desmontagem') {
            sql += ' AND DATE(l.generation_datetime) <= DATE(?)';
            params.push(end_date);
        }`;
if(content.includes(target2)) content = content.replace(target2, replacement2);

// 3. Add manual date filtering for desmontagem
const target3 = `        const labels = await db.all(sql, params);
        res.json(labels);`;
const replacement3 = `        let labels = await db.all(sql, params);
        
        if (view === 'desmontagem') {
            const montagensRaw = await db.all('SELECT event_name, created_at FROM assemblies');
            const eventDates = {};
            for (const m of montagensRaw) {
                if (m.event_name && m.created_at) {
                    if (!eventDates[m.event_name] || m.created_at > eventDates[m.event_name]) {
                        eventDates[m.event_name] = m.created_at;
                    }
                }
            }
            
            labels = labels.filter(l => {
                let d = l.generation_datetime;
                if (l.event_name && eventDates[l.event_name]) {
                    d = eventDates[l.event_name];
                }
                const dateStr = d ? String(d).split('T')[0] : null;
                if (!dateStr) return true;
                
                if (start_date && dateStr < start_date) return false;
                if (end_date && dateStr > end_date) return false;
                return true;
            });
        }
        
        res.json(labels);`;
if(content.includes('const labels = await db.all(sql, params);\r\n        res.json(labels);')) {
    content = content.replace('const labels = await db.all(sql, params);\r\n        res.json(labels);', replacement3);
} else if(content.includes('const labels = await db.all(sql, params);\n        res.json(labels);')) {
    content = content.replace('const labels = await db.all(sql, params);\n        res.json(labels);', replacement3);
}

fs.writeFileSync(path, content, 'utf8');
console.log('Firebase backend fixed.');
