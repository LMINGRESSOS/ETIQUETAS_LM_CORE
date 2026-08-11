const fs = require('fs');
let content = fs.readFileSync('C:\\Users\\LM CORE\\.gemini\\antigravity\\scratch\\etiqueta-core\\firebase\\public\\js\\components\\montagem.js', 'utf8');

content = content.replace(
    /if \(response\.ok\) \{/,
    `if (response.ok) {
                console.log('DEBUG: response is ok');`
);
content = content.replace(
    /this\.historyData = await response\.json\(\);/,
    `this.historyData = await response.json();
                console.log('DEBUG: json parsed, length=', this.historyData.length);`
);
content = content.replace(
    /this\._populateEventFilter\(\);/,
    `this._populateEventFilter();
                console.log('DEBUG: _populateEventFilter done');`
);
content = content.replace(
    /this\.renderAssemblies\(\);/,
    `this.renderAssemblies();
                console.log('DEBUG: renderAssemblies done');`
);
content = content.replace(
    /console\.error\('Erro ao buscar historico de montagens:', error\);/,
    `console.error('Erro ao buscar historico de montagens:', error);
            console.log('DEBUG: catch block hit:', error);`
);

fs.writeFileSync('C:\\Users\\LM CORE\\.gemini\\antigravity\\scratch\\etiqueta-core\\firebase\\public\\js\\components\\montagem.js', content);
console.log('Injected debug statements.');
