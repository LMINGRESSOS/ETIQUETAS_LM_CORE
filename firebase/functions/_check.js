const db = require('./database');
async function r() {
  try {
    const l1 = await db.get('SELECT * FROM labels WHERE id = 1142');
    console.log('1142:', l1);
  } catch (e) { console.error('Error 1142:', e.message); }
  
  try {
    const l2 = await db.get('SELECT * FROM labels WHERE id = 1143');
    console.log('1143:', l2);
  } catch (e) { console.error('Error 1143:', e.message); }

  try {
    const l3 = await db.all('SELECT id, status, code FROM labels ORDER BY id DESC LIMIT 5');
    console.log('Last 5:', l3);
  } catch (e) { console.error('Error all:', e.message); }
}
r();
