const db = require('./database');
async function run() {
  const data = await db.all('SELECT * FROM disassemblies WHERE event_name LIKE \%TOMATE AGRO%\');
  console.log(data.map(d => ({id: d.id, event_name: d.event_name, total_value: d.total_value, is_total: d.is_total})));
}
run().catch(console.error);

