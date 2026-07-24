const fs = require('fs');
const calJs = fs.readFileSync('C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/calendario.js', 'utf8');

// Mock a simple JS environment without JSDOM
const mockWindow = {
    document: {
        getElementById: () => null
    },
    Intl: Intl
};

eval(`
    const window = mockWindow;
    const document = mockWindow.document;
    ${calJs}
    
    calendario.formatCurrency = (value) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
    
    // Simulate copySolicitation internal string building logic
    let itemsText = '';
    const items = [
        { type: '5', qty: 120 },
        { type: '2', qty: 50 },
        { type: 'moedas', qty: 40 },
        { type: 'moedas_miudas', qty: 10 }
    ];
    
    items.forEach(item => {
        const noteName = calendario.TEXT_MAPPING[item.type] || calendario.TYPE_LABELS[item.type] || item.type;
        const itemTotal = (calendario.TYPE_VALUES[item.type] || 0) * (item.qty || 0);
        itemsText += \`\${noteName} = \${calendario.formatCurrency(itemTotal)}\\n\`;
    });
    
    console.log(itemsText);
`);
