/*
  Usage:
    1) Put your raw images in landing/assets_raw/ named s1.*, s2.*, s3.*
       e.g., s1.png, s2.jpg, s3.webp (any common format is fine)
    2) From landing/, run:  npm run screenshots

  This will produce 900x1800 WebP files at:
    public/screenshots/s1.webp
    public/screenshots/s2.webp
    public/screenshots/s3.webp
*/
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT = process.cwd();
const IN_DIR = path.join(ROOT, 'assets_raw');
const OUT_DIR = path.join(ROOT, 'public', 'screenshots');

const targets = ['s1', 's2', 's3'];
const exts = ['.png', '.jpg', '.jpeg', '.webp', '.svg'];

async function ensureDir(p) {
  await fs.promises.mkdir(p, { recursive: true });
}

function findInputFile(base) {
  for (const ext of exts) {
    const p = path.join(IN_DIR, base + ext);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

async function processOne(base) {
  const input = findInputFile(base);
  if (!input) {
    console.warn(`[skip] ${base}: not found in ${IN_DIR} (expected one of ${exts.join(', ')})`);
    return;
  }
  const output = path.join(OUT_DIR, base + '.webp');
  console.log(`[gen] ${path.basename(input)} -> ${path.relative(ROOT, output)}`);

  // 900x1800 portrait, keep aspect, pad with white if needed
  const img = sharp(input)
    .resize(900, 1800, {
      fit: 'contain',
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    })
    .webp({ quality: 82 });

  await img.toFile(output);
}

(async () => {
  await ensureDir(IN_DIR);
  await ensureDir(OUT_DIR);
  for (const t of targets) {
    await processOne(t);
  }
  console.log('Done. If some were skipped, add the missing files to assets_raw and re-run.');
})();
