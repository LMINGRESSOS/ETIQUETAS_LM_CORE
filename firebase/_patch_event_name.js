const fs = require('fs');

// Patch montagem.js for multi-line event name rendering
let montagemFile = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/montagem.js';
let mContent = fs.readFileSync(montagemFile, 'utf8');

const regex = /let evtName =([^;]+);\s*(?:\/\/.*?\s*)?if \(ctx\.measureText\(evtName\)\.width > widthPx - 10\) \{[\s\S]*?ctx\.fillText\(evtName, widthPx \/ 2, heightPx \* (0\.\d+)\);/g;

mContent = mContent.replace(regex, (match, evtNameAssign, yFactor) => {
    return `let evtName =${evtNameAssign};
            fontSize = 18;
            ctx.font = \`bold \${fontSize}px Arial\`;
            
            const words = evtName.split(' ');
            let line1 = '';
            let line2 = '';
            
            for (let i = 0; i < words.length; i++) {
                if (ctx.measureText(line1 + words[i] + ' ').width <= widthPx - 8 && line2 === '') {
                    line1 += words[i] + ' ';
                } else {
                    line2 += words[i] + ' ';
                }
            }
            
            if (line2.trim().length > 0) {
                if (ctx.measureText(line2).width > widthPx - 8) {
                    fontSize = 15;
                    ctx.font = \`bold \${fontSize}px Arial\`;
                }
                ctx.fillText(line1.trim(), widthPx / 2, heightPx * (${yFactor} - 0.05));
                ctx.fillText(line2.trim().substring(0, 30), widthPx / 2, heightPx * (${yFactor} + 0.05));
            } else {
                ctx.fillText(line1.trim(), widthPx / 2, heightPx * ${yFactor});
            }`;
});

fs.writeFileSync(montagemFile, mContent);
console.log('Patched montagem.js');

// Patch index.html maxlength
let indexFile = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/index.html';
let iContent = fs.readFileSync(indexFile, 'utf8');
iContent = iContent.replace(/maxlength="18"/g, 'maxlength="45"');
fs.writeFileSync(indexFile, iContent);
console.log('Patched index.html');

// Patch calculoTroco.js maxlength
let calculoTrocoFile = 'C:/Users/LM CORE/.gemini/antigravity/scratch/etiqueta-core/firebase/public/js/components/calculoTroco.js';
let cContent = fs.readFileSync(calculoTrocoFile, 'utf8');
cContent = cContent.replace(/maxlength="18"/g, 'maxlength="45"');
fs.writeFileSync(calculoTrocoFile, cContent);
console.log('Patched calculoTroco.js');
