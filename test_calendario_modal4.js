const fs = require('fs');
const jsdom = require('jsdom');
const { JSDOM } = jsdom;

const html = fs.readFileSync('C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/index.html', 'utf8');
const calJs = fs.readFileSync('C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/calendario.js', 'utf8');

const dom = new JSDOM(html, { runScripts: "dangerously" });

dom.window.eval('const utils = { formatCurrency: (v) => v, formatDate: (d) => d, copyToClipboard: (v) => v };');
dom.window.eval('const app = { copyToClipboard: (v) => v, showToast: (msg, type) => console.log("Toast:", msg) };');
dom.window.eval(calJs);

setTimeout(() => {
    try {
        console.log("Mocking entry...");
        // Since we appended window.calendario = calendario; it should exist!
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
    }
}, 500);
