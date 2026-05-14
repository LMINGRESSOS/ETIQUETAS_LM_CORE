/**
 * Script de migração COMPLETA: SQLite → Firestore
 * Migra: users, labels, audit_logs
 * Executar com: node migrate-users-to-firestore.js
 */

const admin = require('./firebase/functions/node_modules/firebase-admin');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

let serviceAccount;
try {
    serviceAccount = require('./etiqueta-lm-core-firebase-adminsdk-fbsvc-58f5bcb11a.json');
} catch (e) {
    console.error('❌ Arquivo de credenciais não encontrado!');
    process.exit(1);
}

admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const firestore = admin.firestore();
const DB_PATH = path.join(__dirname, 'database.sqlite');

function readTable(tableName) {
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (err) => {
            if (err) return reject(err);
        });
        db.all(`SELECT * FROM ${tableName}`, [], (err, rows) => {
            db.close();
            if (err) return reject(err);
            resolve(rows);
        });
    });
}

async function setCounter(table, value) {
    await firestore.collection('_counters').doc(table).set({ current: value });
}

async function clearCollection(collectionName) {
    const snap = await firestore.collection(collectionName).get();
    if (snap.empty) return;
    const batches = [];
    let batch = firestore.batch();
    let count = 0;
    snap.docs.forEach(doc => {
        batch.delete(doc.ref);
        count++;
        if (count === 500) {
            batches.push(batch.commit());
            batch = firestore.batch();
            count = 0;
        }
    });
    if (count > 0) batches.push(batch.commit());
    await Promise.all(batches);
}

async function importTable(tableName, rows, transform) {
    if (rows.length === 0) {
        console.log(`  ⚠️  ${tableName}: nenhum registro`);
        return;
    }

    await clearCollection(tableName);

    // Importar em lotes de 500
    let batch = firestore.batch();
    let count = 0;

    for (const row of rows) {
        const data = transform ? transform(row) : { ...row };
        data._numericId = row.id;

        // Converter campos de data para Timestamp do Firestore
        for (const [key, val] of Object.entries(data)) {
            if (val && typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) {
                const d = new Date(val);
                if (!isNaN(d.getTime())) {
                    data[key] = admin.firestore.Timestamp.fromDate(d);
                }
            }
        }

        const docRef = firestore.collection(tableName).doc();
        batch.set(docRef, data);
        count++;

        if (count === 500) {
            await batch.commit();
            batch = firestore.batch();
            count = 0;
        }
    }

    if (count > 0) await batch.commit();

    // Atualizar contador
    const maxId = Math.max(...rows.map(r => r.id || 0));
    await setCounter(tableName, maxId);

    console.log(`  ✅ ${tableName}: ${rows.length} registros importados (max ID: ${maxId})`);
}

async function migrate() {
    console.log('🚀 Iniciando migração completa SQLite → Firestore\n');

    // ── Usuários ──
    console.log('👤 Migrando usuários...');
    const users = await readTable('users');
    users.forEach(u => console.log(`   - ${u.username} (${u.role})`));
    await importTable('users', users);

    // ── Etiquetas ──
    console.log('\n🏷  Migrando etiquetas...');
    const labels = await readTable('labels');
    await importTable('labels', labels);

    // ── Audit Logs ──
    console.log('\n📋 Migrando logs de auditoria...');
    try {
        const logs = await readTable('audit_logs');
        await importTable('audit_logs', logs);
    } catch (e) {
        console.log('  ⚠️  Nenhuma tabela audit_logs encontrada — pulando');
    }

    console.log('\n🎉 Migração completa finalizada com sucesso!');
    console.log('   Acesse: https://etiqueta-lm-core.web.app');
    process.exit(0);
}

migrate().catch(err => {
    console.error('❌ Erro na migração:', err.message);
    console.error(err.stack);
    process.exit(1);
});
