/**
 * Remove fundo branco E inverte as cores para branco (visível em fundo escuro)
 */
const sharp = require('sharp');

const INPUT  = 'firebase/public/assets/logo.png.bak';
const OUTPUT = 'firebase/public/assets/logo.png';

async function run() {
    const { data, info } = await sharp(INPUT)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

    const { width, height, channels } = info;
    const pixels = new Uint8Array(data);

    const THRESHOLD = 230; // acima disso = fundo branco → transparente

    for (let i = 0; i < pixels.length; i += channels) {
        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];

        if (r >= THRESHOLD && g >= THRESHOLD && b >= THRESHOLD) {
            // Fundo branco → transparente
            pixels[i]     = 255;
            pixels[i + 1] = 255;
            pixels[i + 2] = 255;
            pixels[i + 3] = 0;     // alpha 0 = transparente
        } else {
            // Texto escuro → inverter para branco
            pixels[i]     = 255 - r;
            pixels[i + 1] = 255 - g;
            pixels[i + 2] = 255 - b;
            pixels[i + 3] = 255;   // opaco
        }
    }

    await sharp(pixels, { raw: { width, height, channels } })
        .png()
        .toFile(OUTPUT);

    console.log('✅ Logo gerado: fundo transparente + texto branco');
}

run().catch(e => { console.error(e); process.exit(1); });
