/**
 * Emit optimized individual hero-collage tiles (CSS grid LCP).
 * Main photo = LCP; side tiles stay tiny for performance.
 *
 * Run: node scripts/build-hero-collage-tiles.cjs
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT = path.join(__dirname, '..');
const IMG = path.join(ROOT, 'src/assets/images');
const OUT = path.join(IMG, 'hero/collage');
const GUEST = path.join(IMG, 'tours/guest-experiences');

fs.mkdirSync(OUT, { recursive: true });

const jobs = [
  // Main LCP panel — ~60% of hero width.
  {
    src: path.join(IMG, 'hero/carousel-king-coconut.png'),
    out: 'main',
    width: 1100,
    height: 900,
    avifQ: 48,
    webpQ: 70,
    mobileW: 720,
    mobileH: 900,
    mobileAvifQ: 50,
  },
  {
    src: path.join(GUEST, 'tuk-tuk-selfie.png'),
    out: 'tuk',
    width: 480,
    height: 480,
    avifQ: 45,
    webpQ: 68,
  },
  {
    src: path.join(GUEST, 'cycling-pair.png'),
    out: 'cycle',
    width: 420,
    height: 560,
    avifQ: 45,
    webpQ: 68,
  },
  {
    src: path.join(GUEST, 'elephant-bathing-guests.png'),
    out: 'bath',
    width: 420,
    height: 560,
    avifQ: 45,
    webpQ: 68,
  },
  {
    src: path.join(GUEST, 'elephant-ride-forest.png'),
    out: 'ride',
    width: 420,
    height: 560,
    avifQ: 45,
    webpQ: 68,
  },
];

async function writeVariant(job, suffix, width, height, format, quality) {
  const buf = await sharp(job.src)
    .rotate()
    .resize(width, height, {
      fit: 'cover',
      position: 'centre',
      kernel: sharp.kernel.lanczos3,
    })
    .sharpen({ sigma: 0.55, m1: 0.75, m2: 0.35 })
    .modulate({ brightness: 1.02, saturation: 1.05 })
    [format](
      format === 'avif'
        ? { quality, effort: 7, chromaSubsampling: '4:2:0' }
        : { quality, effort: 5, smartSubsample: true },
    )
    .toBuffer();

  const name = `${job.out}${suffix}.${format}`;
  fs.writeFileSync(path.join(OUT, name), buf);
  console.log(`${name}: ${width}x${height} ${(buf.length / 1024).toFixed(1)} KiB`);
  return buf.length;
}

async function run() {
  let total = 0;
  for (const job of jobs) {
    if (!fs.existsSync(job.src)) {
      throw new Error(`Missing ${job.src}`);
    }
    total += await writeVariant(job, '', job.width, job.height, 'avif', job.avifQ);
    total += await writeVariant(job, '', job.width, job.height, 'webp', job.webpQ);
    if (job.mobileW) {
      total += await writeVariant(
        job,
        '-800',
        job.mobileW,
        job.mobileH,
        'avif',
        job.mobileAvifQ,
      );
      total += await writeVariant(job, '-800', job.mobileW, job.mobileH, 'webp', job.webpQ);
    }
  }
  console.log(`total emitted ${(total / 1024).toFixed(1)} KiB (all variants)`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
