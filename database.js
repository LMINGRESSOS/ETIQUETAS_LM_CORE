const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcrypt');

const DB_PATH = path.join(process.cwd(), 'database.sqlite');

class Database {
  constructor() {
    this.db = new sqlite3.Database(DB_PATH, (err) => {
      if (err) {
        console.error('Erro ao conectar ao banco de dados:', err);
      } else {
        console.log('Conectado ao banco de dados SQLite');
        this.initialize();
      }
    });
  }

  initialize() {
    this.db.serialize(() => {
      // Tabela de usuários
      this.db.run(`
        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('master', 'editor')),
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Tabela de etiquetas
      this.db.run(`
        CREATE TABLE IF NOT EXISTS labels (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          created_by INTEGER NOT NULL,
          note_type TEXT NOT NULL CHECK(note_type IN ('2', '5', '10', 'bloco')),
          generation_datetime DATETIME NOT NULL,
          room_time DATETIME,
          time_matches BOOLEAN NOT NULL,
          barcode_data TEXT,
          code TEXT NOT NULL,
          print_count INTEGER DEFAULT 0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (created_by) REFERENCES users(id)
        )
      `);

      // Migração: adicionar print_count em bancos existentes
      this.db.run(`ALTER TABLE labels ADD COLUMN print_count INTEGER DEFAULT 0`, (err) => {
        if (err && !err.message.includes('duplicate column')) { }
      });

      // Migração: campo evento/desmontagem
      this.db.run(`ALTER TABLE labels ADD COLUMN event_name TEXT DEFAULT NULL`, (err) => {
        if (err && !err.message.includes('duplicate column')) { }
      });

      // Migração: soft delete (exclusão lógica com justificativa)
      this.db.run(`ALTER TABLE labels ADD COLUMN deleted_at DATETIME DEFAULT NULL`, (err) => {
        if (err && !err.message.includes('duplicate column')) { }
      });
      this.db.run(`ALTER TABLE labels ADD COLUMN deleted_by INTEGER DEFAULT NULL`, (err) => {
        if (err && !err.message.includes('duplicate column')) { }
      });
      this.db.run(`ALTER TABLE labels ADD COLUMN deletion_reason TEXT DEFAULT NULL`, (err) => {
        if (err && !err.message.includes('duplicate column')) { }
      });

      // Migração: coluna source (desmontagem ou etiqueta)
      this.db.run(`ALTER TABLE labels ADD COLUMN source TEXT DEFAULT 'desmontagem'`, (err) => {
        if (err && !err.message.includes('duplicate column')) { }
      });

      // Tabela de montagens (assemblies)
      this.db.run(`
        CREATE TABLE IF NOT EXISTS assemblies (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          event_name TEXT NOT NULL,
          total_value REAL NOT NULL,
          scanned_labels TEXT NOT NULL, -- JSON array of labels
          created_by INTEGER NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (created_by) REFERENCES users(id)
        )
      `);

      // Tabela de desmontagens (disassemblies)
      this.db.run(`
        CREATE TABLE IF NOT EXISTS disassemblies (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          event_name TEXT NOT NULL,
          total_value REAL NOT NULL,
          scanned_labels TEXT NOT NULL,
          justification TEXT DEFAULT NULL,
          is_total INTEGER DEFAULT 0,
          loose_change REAL DEFAULT 0,
          created_by INTEGER NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (created_by) REFERENCES users(id)
        )
      `);

      // Migrações para disassemblies (bancos existentes)
      this.db.run(`ALTER TABLE disassemblies ADD COLUMN justification TEXT DEFAULT NULL`, (err) => {
        if (err && !err.message.includes('duplicate column')) { }
      });
      this.db.run(`ALTER TABLE disassemblies ADD COLUMN is_total INTEGER DEFAULT 0`, (err) => {
        if (err && !err.message.includes('duplicate column')) { }
      });
      this.db.run(`ALTER TABLE disassemblies ADD COLUMN loose_change REAL DEFAULT 0`, (err) => {
        if (err && !err.message.includes('duplicate column')) { }
      });

      // Tabela de observações do fluxo financeiro
      this.db.run(`
        CREATE TABLE IF NOT EXISTS fluxo_observations (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          event_name TEXT NOT NULL,
          observation TEXT,
          created_by INTEGER,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Tabela de logs de auditoria
      this.db.run(`
        CREATE TABLE IF NOT EXISTS audit_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL,
          action TEXT NOT NULL,
          entity_type TEXT NOT NULL,
          entity_id INTEGER,
          changes TEXT,
          timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users(id)
        )
      `);

      // Criar índices para melhor performance
      this.db.run('CREATE INDEX IF NOT EXISTS idx_labels_created_by ON labels(created_by)');
      this.db.run('CREATE INDEX IF NOT EXISTS idx_labels_note_type ON labels(note_type)');
      this.db.run('CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id)');
      this.db.run('CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp)');

      // Criar usuário master padrão se não existir
      this.createDefaultUser();
    });
  }

  async createDefaultUser() {
    const username = 'admin';
    const password = 'admin123';

    this.db.get('SELECT id FROM users WHERE username = ?', [username], async (err, row) => {
      if (err) {
        console.error('Erro ao verificar usuário padrão:', err);
        return;
      }

      if (!row) {
        const passwordHash = await bcrypt.hash(password, 10);
        this.db.run(
          'INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)',
          [username, passwordHash, 'master'],
          (err) => {
            if (err) {
              console.error('Erro ao criar usuário padrão:', err);
            } else {
              console.log('Usuário master padrão criado com sucesso.');
            }
          }
        );
      }
    });
  }

  // Helper para executar queries com Promise
  run(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.run(sql, params, function (err) {
        if (err) reject(err);
        else resolve({ id: this.lastID, changes: this.changes });
      });
    });
  }

  get(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.get(sql, params, (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }

  all(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.all(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  close() {
    return new Promise((resolve, reject) => {
      this.db.close((err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }
}

module.exports = new Database();
