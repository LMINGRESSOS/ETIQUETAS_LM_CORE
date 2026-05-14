const sharp = require('sharp');

const INPUT = 'sublogol.png';
const FBOUT = 'firebase/public/assets/';

async function run() {
    await sharp(INPUT).resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile('icon.png');
    console.log('icon.png OK (256x256)');

    await sharp(INPUT).resize(32, 32, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(FBOUT + 'favicon-32.png');
    console.log('favicon-32.png OK');

    await sharp(INPUT).resize(192, 192, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(FBOUT + 'favicon-192.png');
    console.log('favicon-192.png OK');

    await sharp(INPUT).resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(FBOUT + 'logo.png');
    console.log('logo.png OK (512x512)');

    console.log('\nTodos os icones gerados com sucesso!');
}

run().catch(e => { console.error(e); process.exit(1); });
