/**
 * fix_all_bugs.js
 * Fixes all bugs in firebase/public/index.html:
 * 1. Emoji mojibake (double-encoded UTF-8)
 * 2. Montagem button !important
 * 3. CSS cache-busting version
 */

const fs = require('fs');
const path = require('path');

const htmlPath = path.join(__dirname, 'firebase', 'public', 'index.html');

// Read file as buffer and convert to string
let content = fs.readFileSync(htmlPath, 'utf8');

// ============================================================
// FIX 1: Replace all broken emoji sequences with correct ones
// ============================================================
const emojiReplacements = [
    // Selection panel (etiqueta)
    ['ðŸ\uFFFD\u0099¹', '🏷️'],       // 🏷️ tag/etiqueta - line 233
    ['ðŸ\u0099©\uFFFD', '🧮'],        // 🧮 abacus/calculadora - line 236  
    ['\uFFFDŒ', '❌'],                // ❌ clear - line 239
    
    // Clientes / B2B
    ['âž\uFFFD¢', '➕'],               // ➕ add - line 248
    ['\uFFFD\uFFFD¦', '◀️'],          // ◀️ back arrow - line 258
    ['\uFFFD\uFFFD¦\uFFFD', '◀️'],    // ◀️ back arrow variant - line 318
    ['âœ\uFFFD', '✏️'],               // ✏️ edit - lines 265, 320
    ['ðŸ\uFFFD\uFFFD\uFFFD', '🗑️'],  // 🗑️ trash - line 266
    
    // B2B search
    ['ðŸ\uFFFD', '🔍'],               // 🔍 search - line 375
    
    // Desmontagem / Montagem
    ['â\uFFFD¶', '▶️'],               // ▶️ play - lines 436, 568, 1014, 1033
    ['ðŸ\u0099° Troco Avulso', '💰 Troco Avulso'],  // 💰 money bag - lines 488, 668
    ['ðŸ\uFFFDº\uFFFD Cancelar', '🛑 Cancelar'],    // 🛑 stop - line 501
    ['ðŸ\uFFFDº\uFFFD Parar', '🛑 Parar'],          // 🛑 stop - line 634
    ['ðŸ·\uFFFD Nova Manual', '🏷️ Nova Manual'],    // 🏷️ tag - line 502
    ['\uFFFD¸\uFFFD Pausar', '⏸️ Pausar'],          // ⏸️ pause - line 505
    ['âœ\uFFFD¦ Concluir Desmontagem', '✅ Concluir Desmontagem'], // ✅ check - line 506
    ['âœ\uFFFD¦ Concluir Troco', '✅ Concluir Troco'],            // ✅ check - line 637
    ['ðŸ\uFFFD¦ Fechar Caixa', '📦 Fechar Caixa'],  // 📦 box - line 635
    ['ðŸ\uFFFD¦ Reabrir Caixa', '📦 Reabrir Caixa'], // 📦 box - line 636
    
    // Blocagem
    ['ðŸŽ¯', '🎯'],                   // 🎯 target - line 616
    ['ðŸ\uFFFD\u0099¦ Mês Atual', '📅 Mês Atual'],  // 📅 calendar - line 688
    ['ðŸ\uFFFD\uFFFD Baixar Modelo', '📥 Baixar Modelo'], // 📥 download - line 689
    ['ðŸ\uFFFD¥ Importar', '📤 Importar'],            // 📤 upload - line 690
    
    // Label form
    ['âœ\uFFFD Sim', '✅ Sim'],        // ✅ check - line 931
    ['âœ\uFFFD Não', '❌ Não'],        // ❌ cross - line 936
    
    // Modals
    ['âš \uFFFD Justificar', '⚠️ Justificar'],   // ⚠️ warning - lines 972, 992
    ['âš \uFFFD Alerta de Blocagem', '⚠️ Alerta de Blocagem'], // ⚠️ - line 1112
    ['âš \uFFFD', '⚠️'],              // ⚠️ warning standalone - line 1099
    
    // Blocagem modal button
    ['ðŸ\u0099Š Ver Blocagem', '👀 Ver Blocagem'], // 👀 eyes - line 1120
];

let fixCount = 0;
for (const [broken, correct] of emojiReplacements) {
    const before = content;
    content = content.split(broken).join(correct);
    if (content !== before) {
        const occurrences = (before.split(broken).length - 1);
        console.log(`  ✓ Fixed "${correct}" (${occurrences} occurrence(s))`);
        fixCount += occurrences;
    }
}

// Also fix the refresh button emoji (appears twice - blocagem and fluxo)
const refreshBroken = content.match(/ðŸ[^\s<"]{0,5}/g);
if (refreshBroken) {
    console.log(`  Found remaining broken sequences: ${JSON.stringify(refreshBroken)}`);
}

// ============================================================
// FIX 2: Remove !important from Montagem start button
// ============================================================
const montagemBefore = content;
content = content.replace(
    'style="display: none !important;"',
    'style="display: none;"'
);
if (content !== montagemBefore) {
    console.log('  ✓ Fixed Montagem button !important');
    fixCount++;
}

// ============================================================
// FIX 3: Update CSS cache-busting version
// ============================================================
const cssBefore = content;
content = content.replace(
    '/styles/main.css?v=81',
    '/styles/main.css?v=113'
);
if (content !== cssBefore) {
    console.log('  ✓ Fixed CSS cache-busting version (81 → 113)');
    fixCount++;
}

// ============================================================
// Write fixed file
// ============================================================
fs.writeFileSync(htmlPath, content, 'utf8');
console.log(`\n✅ Fixed ${fixCount} issues in index.html`);

// Check for any remaining broken sequences
const remaining = content.match(/[ðâ][^\s<"]{1,8}/g);
if (remaining) {
    const unique = [...new Set(remaining)].filter(s => 
        !s.match(/^[a-zA-Z]/) && s.length > 1
    );
    if (unique.length > 0) {
        console.log('\n⚠️  Potentially remaining broken sequences:');
        unique.forEach(s => {
            const lineNum = content.substring(0, content.indexOf(s)).split('\n').length;
            console.log(`  Line ~${lineNum}: "${s}"`);
        });
    }
}
