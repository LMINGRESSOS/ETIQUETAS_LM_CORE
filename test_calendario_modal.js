const fs = require('fs');
const jsdom = require('jsdom');
const { JSDOM } = jsdom;

const html = fs.readFileSync('C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/index.html', 'utf8');

const dom = new JSDOM(html, { runScripts: "dangerously", resources: "usable" });

dom.window.document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        try {
            console.log("Mocking entry...");
            dom.window.calendario.data = [{
                id: 'test_id_123',
                date: '2026-07-23',
                items: []
            }];
            console.log("Calling openEditModal...");
            dom.window.calendario.openEditModal('test_id_123');
            console.log("success! modal active class:", dom.window.document.getElementById('calendarioModal').className);
        } catch(e) {
            console.error('Error:', e.message);
            console.error(e.stack);
        }
    }, 1500);
});
