const { onRequest } = require('firebase-functions/v2/https');
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');

// Importar rotas
const authRoutes = require('./routes/auth.routes');
const usersRoutes = require('./routes/users.routes');
const labelsRoutes = require('./routes/labels.routes');
const logsRoutes = require('./routes/logs.routes');
const assembliesRoutes = require('./routes/assemblies.routes');
const disassembliesRoutes = require('./routes/disassemblies.routes');
const blocagemRoutes = require('./routes/blocagem.routes');
const fluxoRoutes = require('./routes/fluxo.routes');
const clientsRoutes = require('./routes/clients.routes');
const blacklistRoutes = require('./routes/blacklist.routes');
const calendarioRoutes = require('./routes/calendario.routes');

const app = express();

// Middleware
app.use(cors({ origin: true }));
app.use(bodyParser.json({ limit: '10mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '10mb' }));

// Rotas da API
app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/labels', labelsRoutes);
app.use('/api/logs', logsRoutes);
app.use('/api/assemblies', assembliesRoutes);
app.use('/api/disassemblies', disassembliesRoutes);
app.use('/api/blocagem', blocagemRoutes);
app.use('/api/fluxo', fluxoRoutes);
app.use('/api/clients', clientsRoutes);
app.use('/api/blacklist', blacklistRoutes);
app.use('/api/calendario', calendarioRoutes);

// Health check
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Exportar como Cloud Function (acesso público - autenticação gerenciada pelo app)
exports.api = onRequest({ region: 'southamerica-east1', invoker: 'public', memory: '1GiB' }, app);
// bump