/**
 * fix_emojis_v2.js
 * Precise line-by-line emoji fix for firebase/public/index.html
 * Uses exact string matching with Unicode escape sequences
 */

const fs = require('fs');
const path = require('path');

const htmlPath = path.join(__dirname, 'firebase', 'public', 'index.html');
let content = fs.readFileSync(htmlPath, 'utf8');
let lines = content.split('\n');

function fixLine(lineNum, searchStr, replaceStr) {
    const idx = lineNum - 1;
    if (idx >= 0 && idx < lines.length) {
        if (lines[idx].includes(searchStr)) {
            lines[idx] = lines[idx].replace(searchStr, replaceStr);
            console.log(`  ✓ L${lineNum}: Fixed → ${replaceStr.substring(0, 30)}`);
            return true;
        } else {
            console.log(`  ✗ L${lineNum}: Pattern not found: ${JSON.stringify(searchStr.substring(0, 30))}`);
            // Show what's actually there
            const trimmed = lines[idx].trim().substring(0, 80);
            console.log(`    Actual: ${trimmed}`);
            return false;
        }
    }
    return false;
}

console.log('Fixing emoji encoding issues...\n');

// L233: 🔍\u009c\ufffd¹ → 🏷️ (tag)  
fixLine(233, '\uD83D\uDD0D\u009C\uFFFD\u00B9', '🏷️');

// L236: 🔍\u0093©\ufffd\u008f → 🧮 (abacus)
fixLine(236, '\uD83D\uDD0D\u0093\u00A9\uFFFD\u008F', '🧮');

// L258: already fixed ◀️, but L318 has trailing chars
fixLine(318, '◀️\uFFFD\u008F', '◀️');

// L265: â\u0153\u008f\ufffd\u008f → ✏️ (pencil)
fixLine(265, '\u00E2\u0153\u008F\uFFFD\u008F', '✏️');

// L266: 🔍\u0094\ufffd\u0098\ufffd\u008f → 🗑️ (trash)
fixLine(266, '\uD83D\uDD0D\u0094\uFFFD\u0098\uFFFD\u008F', '🗑️');

// L320: â\u0153\u008f\ufffd\u008f → ✏️ (pencil)
fixLine(320, '\u00E2\u0153\u008F\uFFFD\u008F', '✏️');

// L375: 🔍\u009d\u008d → 🔍 (magnifying glass)
fixLine(375, '\uD83D\uDD0D\u009D\u008D', '🔍');

// L436: â\ufffd\u0093¶ → ▶️ (play)
fixLine(436, '\u00E2\uFFFD\u0093\u00B6', '▶️');

// L488: 🔍\u0099° → 💰 (money)
fixLine(488, '\uD83D\uDD0D\u0099\u00B0', '💰');

// L501: 🔍º\ufffd\u0098 → 🛑 (stop)
fixLine(501, '\uD83D\uDD0D\u00BA\uFFFD\u0098', '🛑');

// L502: ðŸ·\ufffd\u008f → 🏷️ (tag)
fixLine(502, '\u00F0\u0178\u008F\u00B7\uFFFD\u008F', '🏷️');

// L505: \ufffd¸\ufffd\u008f → ⏸️ (pause)
fixLine(505, '\uFFFD\u00B8\uFFFD\u008F', '⏸️');

// L506: ✏️¦ → ✅ (checkmark)
fixLine(506, '✏️\u00A6', '✅');

// L568: â\ufffd\u0093¶ → ▶️ (play)
fixLine(568, '\u00E2\uFFFD\u0093\u00B6', '▶️');

// L616: 🎯ã → 🎯 (target - remove trailing ã)
fixLine(616, '🎯\u00E3', '🎯');

// L634: 🔍º\ufffd\u0098 → 🛑 (stop)
fixLine(634, '\uD83D\uDD0D\u00BA\uFFFD\u0098', '🛑');

// L635: 🔍\u009c¦ → 📦 (box)
fixLine(635, '\uD83D\uDD0D\u009C\u00A6', '📦');

// L636: 🔍\u009c¦ → 📦 (box)
fixLine(636, '\uD83D\uDD0D\u009C\u00A6', '📦');

// L637: ✏️¦ → ✅ (check)
fixLine(637, '✏️\u00A6', '✅');

// L668: 🔍\u0099° → 💰 (money)
fixLine(668, '\uD83D\uDD0D\u0099\u00B0', '💰');

// L688: 🔍\u009c\ufffd¦ → 📅 (calendar) - with ê wrappers
fixLine(688, '\uD83D\uDD0D\u009C\uFFFD\u00A6', '📅');
// Remove surrounding ê characters if present
lines[687] = lines[687].replace(/\u00EA📅\u00EA/g, '📅');

// L689: 🔍\u009c\ufffd\u009e → 📥 (download)
fixLine(689, '\uD83D\uDD0D\u009C\uFFFD\u009E', '📥');

// L690: 🔍\u009c¥ → 📤 (upload) - with ã wrappers
fixLine(690, '\uD83D\uDD0D\u009C\u00A5', '📤');
lines[689] = lines[689].replace(/\u00E3📤\u00E3/g, '📤');

// L691: 🔍\u009d\ufffd\u009e → 🔄 (refresh)
fixLine(691, '\uD83D\uDD0D\u009D\uFFFD\u009E', '🔄');

// L732: 🔍\u009d\ufffd\u009e → 🔄 (refresh)
fixLine(732, '\uD83D\uDD0D\u009D\uFFFD\u009E', '🔄');

// L931: ✏️\u009c → ✅ (check)
fixLine(931, '✏️\u009C', '✅');

// L936: ✏️\u0094ã → ❌ (cross)  
fixLine(936, '✏️\u0094\u00E3', '❌');

// L972: â\u0161\u00a0\ufffd\u008fã → ⚠️ (warning)
fixLine(972, '\u00E2\u0161\u00A0\uFFFD\u008F\u00E3', '⚠️');

// L992: same as 972
fixLine(992, '\u00E2\u0161\u00A0\uFFFD\u008F\u00E3', '⚠️');

// L1014: â\ufffd\u0093¶ → ▶️ (play)
fixLine(1014, '\u00E2\uFFFD\u0093\u00B6', '▶️');

// L1033: â\ufffd\u0093¶ → ▶️ (play)
fixLine(1033, '\u00E2\uFFFD\u0093\u00B6', '▶️');

// L1099: â\u0161\u00a0\ufffd\u008f → ⚠️ (warning)
fixLine(1099, '\u00E2\u0161\u00A0\uFFFD\u008F', '⚠️');

// L1112: â\u0161\u00a0\ufffd\u008f → ⚠️ (warning)
fixLine(1112, '\u00E2\u0161\u00A0\uFFFD\u008F', '⚠️');

// L1120: 🔍\u009cŠ → 👀 (eyes)
fixLine(1120, '\uD83D\uDD0D\u009C\u0160', '👀');

// Also clean up any remaining ê wrappers on line 688
lines[687] = lines[687].replace(/\u00EA/g, '');

// Rejoin and write
content = lines.join('\n');
fs.writeFileSync(htmlPath, content, 'utf8');

console.log('\n✅ Emoji fix complete!');

// Verify
const verifyContent = fs.readFileSync(htmlPath, 'utf8');
const verifyLines = verifyContent.split('\n');
const checkLines = [233,236,265,266,318,320,375,436,488,501,502,505,506,568,616,634,635,636,637,668,688,689,690,691,732,931,936,972,992,1014,1033,1099,1112,1120];
let hasIssues = false;
checkLines.forEach(n => {
    const line = verifyLines[n-1];
    if (!line) return;
    let hasBroken = false;
    for (let i = 0; i < line.length; i++) {
        const c = line.charCodeAt(i);
        if (c === 0xFFFD || (c >= 0x80 && c <= 0x9F)) {
            hasBroken = true;
            break;
        }
    }
    if (hasBroken) {
        hasIssues = true;
        const trimmed = line.trim().substring(0, 80);
        console.log(`  ⚠️ L${n} still has issues: ${trimmed}`);
    }
});

if (!hasIssues) {
    console.log('✅ All emoji lines verified clean!');
}
