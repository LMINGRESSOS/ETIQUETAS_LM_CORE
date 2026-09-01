const sql = \
SELECT a.id, a.event_id, a.event_name, a.total_value, u.username as created_by_username
FROM assemblies a
LEFT JOIN users u ON a.created_by = u.id
\;
const match = sql.match(/SELECT\s+(.+?)\s+FROM/is);
if (match) {
    const fields = match[1].split(',').map(s => s.trim());
    console.log(fields);
}

