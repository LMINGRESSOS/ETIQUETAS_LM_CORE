const fs = require('fs');
const path = './firebase/functions/routes/labels.routes.js';
let content = fs.readFileSync(path, 'utf8');

const target1 = `        let sql = \`
      SELECT l.*, u.username as created_by_username,
             du.username as deleted_by_username
      FROM labels l 
      JOIN users u ON l.created_by = u.id 
      LEFT JOIN users du ON l.deleted_by = du.id
      WHERE 1=1
    \`;`;
const replacement1 = `        let sql = \`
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
content = content.replace(target1, replacement1);

const target2 = `        if (start_date) {
            sql += ' AND DATE(l.generation_datetime) >= DATE(?)';
            params.push(start_date);
        }

        if (end_date) {
            sql += ' AND DATE(l.generation_datetime) <= DATE(?)';
            params.push(end_date);
        }`;
const replacement2 = `        if (start_date) {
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
content = content.replace(target2, replacement2);

fs.writeFileSync(path, content, 'utf8');
console.log('Replaced');
