const fs = require('fs');
const path = require('path');

// Fix encoding for all public files
const publicDir = path.join(__dirname, 'firebase', 'public');

function fixFile(filePath) {
    let bytes = fs.readFileSync(filePath);
    let changed = true;
    let totalFixes = 0;
    
    // Keep running passes until no more changes
    while (changed) {
        changed = false;
        const result = [];
        let i = 0;
        
        while (i < bytes.length) {
            // Triple encode: C3 83 C2 83 C3 82 C2 xx -> C3 xx
            if (i + 7 < bytes.length &&
                bytes[i] === 0xC3 && bytes[i+1] === 0x83 &&
                bytes[i+2] === 0xC2 && bytes[i+3] === 0x83 &&
                bytes[i+4] === 0xC3 && bytes[i+5] === 0x82 &&
                bytes[i+6] === 0xC2) {
                result.push(0xC3, bytes[i+7]);
                i += 8;
                totalFixes++;
                changed = true;
            }
            // Double encode C3 83 C2 xx -> C3 xx
            else if (i + 3 < bytes.length &&
                bytes[i] === 0xC3 && bytes[i+1] === 0x83 &&
                bytes[i+2] === 0xC2) {
                result.push(0xC3, bytes[i+3]);
                i += 4;
                totalFixes++;
                changed = true;
            }
            // Double encode C3 82 C2 xx -> C2 xx
            else if (i + 3 < bytes.length &&
                bytes[i] === 0xC3 && bytes[i+1] === 0x82 &&
                bytes[i+2] === 0xC2) {
                result.push(0xC2, bytes[i+3]);
                i += 4;
                totalFixes++;
                changed = true;
            }
            // Double encode for 4-byte UTF-8 (emojis): C3 8F C2 xx -> CF xx  (and similar)
            else if (i + 3 < bytes.length &&
                bytes[i] === 0xC3 && bytes[i+2] === 0xC2 &&
                bytes[i+1] >= 0x80 && bytes[i+1] <= 0xBF) {
                // This maps C3 xx C2 yy -> (xx+0x40) yy for some patterns
                // Actually for emojis it's more complex. Let's handle the C3 8x pattern
                const highByte = 0xC0 | (bytes[i+1] & 0x3F); // reconstruct original
                result.push(highByte, bytes[i+3]);
                i += 4;
                totalFixes++;
                changed = true;
            }
            else {
                result.push(bytes[i]);
                i++;
            }
        }
        
        bytes = Buffer.from(result);
    }
    
    // Remove BOM if present
    if (bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) {
        bytes = bytes.slice(3);
        totalFixes++;
    }
    
    return { bytes, totalFixes };
}

// Process all relevant files
const extensions = ['.html', '.js', '.css'];
function walkDir(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory() && entry.name !== 'node_modules') {
            walkDir(fullPath);
        } else if (entry.isFile() && extensions.some(ext => entry.name.endsWith(ext))) {
            const { bytes, totalFixes } = fixFile(fullPath);
            if (totalFixes > 0) {
                fs.writeFileSync(fullPath, bytes);
                console.log(`FIXED: ${path.relative(publicDir, fullPath)} (${totalFixes} fixes)`);
            }
        }
    }
}

walkDir(publicDir);
console.log('Done!');
