const fs = require('fs');
const path = process.argv[2];
let text = fs.readFileSync(path, 'utf8');

// Find and list all remaining non-ASCII sequences that look like mojibake
const lines = text.split(/\r?\n/);
lines.forEach((line, i) => {
    // Check for common mojibake byte patterns
    if (/[ðâÃÅ]/.test(line) && /[\uFFFD�]/.test(line)) {
        // Find the mojibake sequences
        const matches = line.match(/[ðâÃÅ][^\s<>"']{1,10}[\uFFFD�]/g);
        if (matches) {
            matches.forEach(m => {
                const hex = [...m].map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join(' ');
                console.log(`Line ${i+1}: "${m}" -> hex: ${hex}`);
            });
        }
    }
});
