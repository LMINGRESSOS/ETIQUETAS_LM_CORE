const db = require('./database');
const conditions = db._parseWhereConditions("(a.client_id = ? OR a.client_id = ?)", ["1", 1]);
console.log(JSON.stringify(conditions, null, 2));
