const sharp = require('sharp');
const fs = require('fs');

const INPUT = 'C:\\Users\\LM CORE\\.gemini\\antigravity\\brain\\b106a55c-930d-4c88-9808-13489ca85f74\\media__1776282871778.png';
const OUTPUT = 'C:\\Users\\LM CORE\\.gemini\\antigravity\\scratch\\etiqueta-core\\firebase\\public\\assets\\logo.png';

async function processImage() {
    console.log("Reading from:", INPUT);
    const { data, info } = await sharp(INPUT)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

    const { width, height, channels } = info;
    const pixels = new Uint8Array(data);

    let hasDarkPixels = false;
    const THRESHOLD = 230;

    for (let i = 0; i < pixels.length; i += channels) {
        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];
        const a = pixels[i + 3];

        if (a > 0 && r < THRESHOLD) {
            hasDarkPixels = true;
        }

        if (r >= THRESHOLD && g >= THRESHOLD && b >= THRESHOLD) {
            // Branco vira transparente
            pixels[i] = 255;
            pixels[i + 1] = 255;
            pixels[i + 2] = 255;
            pixels[i + 3] = 0;
        } else {
            // O que não é branco vira branco (se for inverter as cores para ficar branco)
            pixels[i] = 255;
            pixels[i + 1] = 255;
            pixels[i + 2] = 255;
            // Mantém o alpha original (ou seja, se já era opaco, fica opaco, se era escuro vira branco)
            pixels[i+3] = a; 
        }
    }

    await sharp(pixels, { raw: { width, height, channels } })
        .png()
        .toFile(OUTPUT);

    console.log("✅ Success. Image converted and saved to", OUTPUT);
}

processImage().catch(e => {
    console.error(e);
});
