/**
 * Resize and compress photos for the website.
 *
 *   npm run photos
 *
 * Reads every .jpg/.jpeg/.png in photos/originals/ (not served publicly) and
 * writes web copies to public/img/photos/<name>-<width>.jpg. Metadata such as
 * GPS location is stripped. Before a photo appears on the site it must also
 * be added to data/photos.js with its consent record.
 */

const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const SOURCE_DIR = path.join(__dirname, '..', 'photos', 'originals');
const OUTPUT_DIR = path.join(__dirname, '..', 'public', 'img', 'photos');
const WIDTHS = [640, 1280];
const QUALITY = 72;

async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const files = fs.readdirSync(SOURCE_DIR).filter((file) => /\.(jpe?g|png)$/i.test(file));

  for (const file of files) {
    const name = path.parse(file).name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const source = path.join(SOURCE_DIR, file);
    const { width, height } = await sharp(source).rotate().metadata();

    for (const targetWidth of WIDTHS) {
      const output = path.join(OUTPUT_DIR, `${name}-${targetWidth}.jpg`);
      const info = await sharp(source)
        .rotate() // apply camera orientation, then metadata is dropped
        // Fit inside a square box so tall photos aren't larger than wide ones.
        .resize({ width: targetWidth, height: targetWidth, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: QUALITY, mozjpeg: true })
        .toFile(output);
      console.log(`${path.basename(output).padEnd(34)} ${info.width}x${info.height}  ${Math.round(info.size / 1024)} KB`);
    }
    console.log(`  (original ${width}x${height})`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
