const admin = require('./firebase/functions/node_modules/firebase-admin');
const bcrypt = require('bcrypt');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// Initialize Firebase
const serviceAccount = require('./etiqueta-lm-core-firebase-adminsdk-fbsvc-58f5bcb11a.json');
admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const firestore = admin.firestore();

const DB_PATH = path.join(__dirname, 'database.sqlite');
const USERNAME = 'antigravity';
const PASSWORD = '123';
const ROLE = 'master';

async function addAiUser() {
    console.log(`Buscando/criando usuario: ${USERNAME}`);
    const passwordHash = await bcrypt.hash(PASSWORD, 10);
    let nextId = 0;

    // 1. Add to SQLite
    await new Promise((resolve, reject) => {
        const db = new sqlite3.Database(DB_PATH, (err) => {
            if (err) return reject(err);
        });

        db.get('SELECT id FROM users WHERE username = ?', [USERNAME], (err, row) => {
            if (err) return reject(err);
            if (row) {
                console.log('Usuario ja existe no SQLite, ID:', row.id);
                nextId = row.id;
                db.close();
                resolve();
            } else {
                db.run('INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)', [USERNAME, passwordHash, ROLE], function(err) {
                    if (err) return reject(err);
                    console.log('Usuario criado no SQLite com ID:', this.lastID);
                    nextId = this.lastID;
                    db.close();
                    resolve();
                });
            }
        });
    });

    // 2. Add to Firestore
    const usersRef = firestore.collection('users');
    const snapshot = await usersRef.where('username', '==', USERNAME).get();

    if (!snapshot.empty) {
        console.log('Usuario ja existe no Firestore');
    } else {
        // If not in firestore, we need to add it with the _numericId
        await usersRef.add({
            username: USERNAME,
            password_hash: passwordHash,
            role: ROLE,
            _numericId: nextId,
            created_at: admin.firestore.FieldValue.serverTimestamp()
        });
        
        // Update the counter
        const counterRef = firestore.collection('_counters').doc('users');
        await firestore.runTransaction(async (transaction) => {
            const counterDoc = await transaction.get(counterRef);
            if (!counterDoc.exists || counterDoc.data().current < nextId) {
                transaction.set(counterRef, { current: nextId });
            }
        });

        console.log('Usuario criado no Firestore com _numericId:', nextId);
    }

    console.log('Processo finalizado!');
    process.exit(0);
}

addAiUser().catch(err => {
    console.error('Erro:', err);
    process.exit(1);
});
