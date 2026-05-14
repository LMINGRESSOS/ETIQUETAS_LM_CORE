const fs = require('fs');
const path = process.argv[2];
let text = fs.readFileSync(path, 'utf8');
let count = 0;

// Remaining mojibake patterns found by analysis
const replacements = [
    // ✏️ (pencil) - â Å" \uFFFD -> ✏️
    ['\u00e2\u00c5\u201c\u008f\ufffd', '✏️'],
    // 🏷️ (label tag) - ð Ÿ · \uFFFD -> 🏷️  
    ['\u00f0\u0178\u008f\u00b7\ufffd', '🏷️'],
    // 🗑️ (trash) - ð Ÿ â€" â€˜ \uFFFD -> 🗑️
    ['\u00f0\u0178\u00e2\u20ac\u201d\u00e2\u20ac\u02dc\ufffd', '🗑️'],
];

replacements.forEach(([from, to]) => {
    const regex = new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
    const matches = text.match(regex);
    if (matches) {
        console.log(`  Fixed ${matches.length}x: "${to}"`);
        text = text.replace(regex, to);
        count += matches.length;
    }
});

if (count > 0) {
    fs.writeFileSync(path, text, 'utf8');
    console.log(`\nFixed ${count} remaining mojibake instances`);
} else {
    console.log('No remaining mojibake found');
}
