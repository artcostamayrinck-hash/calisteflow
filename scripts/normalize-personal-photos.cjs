/**
 * Normaliza as fotos pessoais para 4:3 (800x600), sem confiar no metadata
 * informado. Roda sobre os arquivos reais em src/assets/exercises.
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const DIR = path.join(__dirname, '..', 'src', 'assets', 'exercises');
const WIDTH = 800;
const HEIGHT = 600;

(async () => {
  let changed = 0;
  for (const file of fs.readdirSync(DIR).filter(name => name.endsWith('.webp'))) {
    const full = path.join(DIR, file);
    const input = fs.readFileSync(full);
    const meta = await sharp(input).metadata();
    if (meta.width === WIDTH && meta.height === HEIGHT) continue;
    const buffer = await sharp(input)
      .resize(WIDTH, HEIGHT, { fit: 'cover', position: 'centre' })
      .webp({ quality: 82 })
      .toBuffer();
    fs.writeFileSync(full, buffer);
    changed += 1;
    console.log(`normalizada ${file}: ${meta.width}x${meta.height} -> ${WIDTH}x${HEIGHT}`);
  }
  console.log(changed === 0 ? 'todas as fotos ja estavam em 800x600' : `${changed} foto(s) normalizada(s)`);
})().catch(error => {
  console.error(error);
  process.exit(1);
});