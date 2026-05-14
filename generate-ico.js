/**
 * Gera icon.ico manualmente usando sharp para os PNGs
 * e construindo o formato ICO diretamente (sem dependência problemática)
 */
const sharp = require('sharp');
const fs = require('fs');

const SIZES = [16, 32, 48, 256];

async function buildIco() {
    const pngs = [];

    for (const size of SIZES) {
        const buf = await sharp('sublogol.png')
            .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
            .png()
            .toBuffer();
        pngs.push({ size, buf });
    }

    // Montar ICO manualmente
    // Formato ICO: Header (6 bytes) + Directory entries (16 bytes cada) + Image data
    const count = pngs.length;
    const headerSize = 6;
    const dirEntrySize = 16;
    const directorySize = count * dirEntrySize;
    const totalHeaderAndDir = headerSize + directorySize;

    // Calcular offsets
    let offset = totalHeaderAndDir;
    const entries = pngs.map(({ size, buf }) => {
        const entry = { size, buf, offset };
        offset += buf.length;
        return entry;
    });

    // Header ICO
    const header = Buffer.alloc(6);
    header.writeUInt16LE(0, 0);      // Reserved
    header.writeUInt16LE(1, 2);      // Type: ICO
    header.writeUInt16LE(count, 4);  // Count

    // Directory entries
    const dirBuffers = entries.map(({ size, buf, offset }) => {
        const d = Buffer.alloc(16);
        d.writeUInt8(size === 256 ? 0 : size, 0);  // Width (0 = 256)
        d.writeUInt8(size === 256 ? 0 : size, 1);  // Height
        d.writeUInt8(0, 2);          // Color count
        d.writeUInt8(0, 3);          // Reserved
        d.writeUInt16LE(1, 4);       // Planes
        d.writeUInt16LE(32, 6);      // Bit count
        d.writeUInt32LE(buf.length, 8); // Size of image
        d.writeUInt32LE(offset, 12); // Offset
        return d;
    });

    const ico = Buffer.concat([header, ...dirBuffers, ...entries.map(e => e.buf)]);
    fs.writeFileSync('icon.ico', ico);
    console.log('icon.ico gerado com sucesso! (' + SIZES.join(', ') + 'px)');
}

buildIco().catch(e => { console.error(e); process.exit(1); });
