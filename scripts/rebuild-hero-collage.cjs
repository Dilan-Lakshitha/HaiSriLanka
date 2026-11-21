/**
 * Rebuild carousel-guest-moments from individual guest photos (not the soft
 * pre-baked collage), then emit LCP AVIF/WebP variants sized for performance.
 *
 * Run: node scripts/rebuild-hero-collage.cjs
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT = path.join(__dirname, '..');
const IMG = path.join(ROOT, 'src/assets/images');
const HERO = path.join(IMG, 'hero');
const GUEST = path.join(IMG, 'tours/guest-experiences');

const W = 1920;
const H = 1080;
const GAP = 6;
const LEFT_W = Math.round(W * 0.58);
const RIGHT_X = LEFT_W + GAP;
const RIGHT_W = W - RIGHT_X;
const CELL_W = Math.floor((RIGHT_W - GAP) / 2);
const CELL_H = Math.floor((H - GAP) / 2);
const RIGHT_W2 = RIGHT_W - CELL_W - GAP; // absorb remainder
const BOTTOM_H = H - CELL_H - GAP;

const panels = [
  {
    file: path.join(HERO, 'carousel-king-coconut.png'),
    left: 0,
    top: 0,
    width: LEFT_W,
    height: H,
  },
  {
    file: path.join(GUEST, 'tuk-tuk-selfie.png'),
    left: RIGHT_X,
    top: 0,
    width: CELL_W,
    height: CELL_H,
  },
  {
    file: path.join(GUEST, 'cycling-pair.png'),
    left: RIGHT_X + CELL_W + GAP,
    top: 0,
    width: RIGHT_W2,
    height: CELL_H,
  },
  {
    file: path.join(GUEST, 'elephant-bathing-guests.png'),
    left: RIGHT_X,
    top: CELL_H + GAP,
    width: CELL_W,
    height: BOTTOM_H,
  },
  {
    file: path.join(GUEST, 'elephant-ride-forest.png'),
    left: RIGHT_X + CELL_W + GAP,
    top: CELL_H + GAP,
    width: RIGHT_W2,
    height: BOTTOM_H,
  },
];

async function fitCover(file, width, height) {
  return sharp(file)
    .rotate()
    .resize(width, height, { fit: 'cover', position: 'centre', kernel: sharp.kernel.lanczos3 })
    .toBuffer();
}

async function rebuildMaster() {
  const composites = [];
  for (const p of panels) {
    if (!fs.existsSync(p.file)) {
      throw new Error(`Missing panel: ${p.file}`);
    }
    const input = await fitCover(p.file, p.width, p.height);
    composites.push({ input, left: p.left, top: p.top });
  }

  const masterPath = path.join(HERO, 'carousel-guest-moments.jpg');
  await sharp({
    create: {
      width: W,
      height: H,
      channels: 3,
      background: { r: 11, g: 45, b: 38 },
    },
  })
    .composite(composites)
    // Mild clarity — avoid heavy sharpen (inflates AVIF size).
    .sharpen({ sigma: 0.7, m1: 0.85, m2: 0.4 })
    .modulate({ brightness: 1.02, saturation: 1.06 })
    .jpeg({ quality: 92, mozjpeg: true })
    .toFile(masterPath);

  const size = fs.statSync(masterPath).size;
  console.log(`master JPG: ${W}x${H} ${(size / 1024).toFixed(1)} KiB`);
  return masterPath;
}

async function emit(masterPath, outName, width, format, quality) {
  const outPath = path.join(HERO, outName);
  const pipeline = sharp(masterPath)
    .rotate()
    .resize({
      width,
      withoutEnlargement: true,
      kernel: sharp.kernel.lanczos3,
    })
    .sharpen({ sigma: 0.45, m1: 0.65, m2: 0.3 });

  const buf =
    format === 'avif'
      ? await pipeline
          .avif({ quality, effort: 7, chromaSubsampling: '4:2:0' })
          .toBuffer()
      : await pipeline.webp({ quality, effort: 5, smartSubsample: true }).toBuffer();

  fs.writeFileSync(outPath, buf);
  const meta = await sharp(buf).metadata();
  console.log(
    `${outName}: ${meta.width}x${meta.height} ${(buf.length / 1024).toFixed(1)} KiB (q${quality} ${format})`,
  );
}

async function run() {
  const master = await rebuildMaster();

  // Desktop LCP — Chrome uses AVIF. ~110 KiB at 1600w.
  await emit(master, 'carousel-guest-moments.avif', 1600, 'avif', 42);
  await emit(master, 'carousel-guest-moments-960.avif', 1600, 'avif', 42);
  // WebP fallback — ~150–160 KiB.
  await emit(master, 'carousel-guest-moments.webp', 1200, 'webp', 62);
  await emit(master, 'carousel-guest-moments-960.webp', 1200, 'webp', 62);

  // Mobile LCP — ~50–65 KiB.
  await emit(master, 'carousel-guest-moments-800.avif', 900, 'avif', 48);
  await emit(master, 'carousel-guest-moments-800.webp', 900, 'webp', 64);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
