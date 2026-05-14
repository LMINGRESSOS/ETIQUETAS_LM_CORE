const fs = require('fs');
const path = process.argv[2];
const buf = fs.readFileSync(path);
const text = buf.toString('utf8');

// Known mojibake patterns and their correct UTF-8 replacements
const replacements = [
    // Triple-encoded emojis
    ['ðŸâ€œ¦', '📦'],      // box
    ['ðŸâ€œ·', '📷'],      // camera
    ['ðŸ·\uFFFD', '🏷️'],   // label tag
    ['ðŸâ€"â€˜\uFFFD', '🗑️'], // trash
    ['ðŸâ€œâ€¹', '📋'],      // clipboard
    ['\uFFFD³', '⏳'],      // hourglass
    ['âÅ"\uFFFD', '✏️'],    // pencil
    ['âÅ"â€"', '✖'],          // X mark
    ['ââ€ ³', '↳'],          // arrow
    ['ââ‚¬¢', '•'],          // bullet
    ['ââ‚¬â€', '—'],          // em-dash

    // Double-encoded Portuguese characters
    ['NÃƒ£o', 'Não'],
    ['NÃ£o', 'Não'],
    ['histÃƒ³rico', 'histórico'],
    ['histÃ³rico', 'histórico'],
    ['versÃƒ£o', 'versão'],
    ['versÃ£o', 'versão'],
    ['adiÃƒ§Ãƒ£o', 'adição'],
    ['clicÃƒ¡veis', 'clicáveis'],
    ['aplicÃƒ¡vel', 'aplicável'],
    ['cÃƒ³digo', 'código'],
    ['cÃ³digo', 'código'],
    ['TerÃƒ§a', 'Terça'],
    ['TerÃ§a', 'Terça'],
    ['Ã©', 'é'],
    ['Ãƒ©', 'é'],
    ['Ã£', 'ã'],
    ['Ãƒ£', 'ã'],
    ['Ã§', 'ç'],
    ['Ãƒ§', 'ç'],
    ['Ã³', 'ó'],
    ['Ãƒ³', 'ó'],
    ['Ã¡', 'á'],
    ['Ãƒ¡', 'á'],
    ['Ã­', 'í'],
    ['Ãƒ­', 'í'],
    ['Ãƒ¢', 'â'],
    ['Ã¢', 'â'],
    ['Ãƒº', 'ú'],
    ['Ãº', 'ú'],
    ['Ã¢o', 'ão'],
    ['Ã§Ã£o', 'ção'],
];

let result = text;
let totalFixes = 0;

replacements.forEach(([from, to]) => {
    const count = (result.match(new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
    if (count > 0) {
        console.log(`  "${from}" -> "${to}" (${count} occurrences)`);
        result = result.split(from).join(to);
        totalFixes += count;
    }
});

if (totalFixes > 0) {
    fs.writeFileSync(path, result, 'utf8');
    console.log(`\nFixed ${totalFixes} mojibake instances in ${path}`);
} else {
    console.log(`No mojibake found in ${path}`);
}
