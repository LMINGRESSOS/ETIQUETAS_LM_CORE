const fs = require('fs');
let code = fs.readFileSync('functions/index.js', 'utf8');

if (!code.includes('calendarioRoutes')) {
    // Add import
    code = code.replace(
        "const blacklistRoutes = require('./routes/blacklist.routes');",
        "const blacklistRoutes = require('./routes/blacklist.routes');\nconst calendarioRoutes = require('./routes/calendario.routes');"
    );

    // Add app.use
    code = code.replace(
        "app.use('/api/blacklist', blacklistRoutes);",
        "app.use('/api/blacklist', blacklistRoutes);\napp.use('/api/calendario', calendarioRoutes);"
    );

    fs.writeFileSync('functions/index.js', code, 'utf8');
    console.log('calendarioRoutes added to index.js');
} else {
    console.log('calendarioRoutes already in index.js');
}
