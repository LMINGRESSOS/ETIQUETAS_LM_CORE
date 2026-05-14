const fs = require('fs'); 
let content = fs.readFileSync('public/js/app.js', 'utf8'); 
content = content.replace("getElementById('blocagemAlertContent')", "getElementById('blocagemAlertBody')");

// Also optimize the load times!
content = content.replace("const labelsResponse = await this.apiRequest('/api/labels');\r\n            if (!labelsResponse.ok) return;\r\n            const labels = await labelsResponse.json();", "let labels = []; if (window.dashboard && dashboard.data && dashboard.data.length > 0) { labels = dashboard.data; } else if (window.etiquetaModule && etiquetaModule.labels && etiquetaModule.labels.length > 0) { labels = etiquetaModule.labels; } else { const labelsResponse = await this.apiRequest('/api/labels'); if (!labelsResponse.ok) return; labels = await labelsResponse.json(); }");

fs.writeFileSync('public/js/app.js', content);
console.log("Fixed!");
