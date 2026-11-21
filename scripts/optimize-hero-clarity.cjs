/**
 * Re-encode homepage hero LCP / carousel slides from master JPG/PNG sources.
 * Goal: sharper on-screen look (more pixels + mild sharpen) without large Lighthouse payloads.
 * Always encode from masters — never recompress already-lossy WebP/AVIF.
 *
 * Run: node scripts/optimize-hero-clarity.cjs
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT = path.join(__dirname, '..');
const HERO = path.join(ROOT, 'src/assets/images/hero');

const jobs = [
  // Mobile LCP (~max-width 900px). ~49 KiB AVIF.
  {
    master: 'carousel-guest-moments.jpg',
    out: 'carousel-guest-moments-800.avif',
    width: 800,
    format: 'avif',
    quality: 48,
  },
  {
    master: 'carousel-guest-moments.jpg',
    out: 'carousel-guest-moments-800.webp',
    width: 800,
    format: 'webp',
    quality: 58,
  },
  // Desktop LCP — 1280w AVIF (~69 KiB). Stops soft upscale; Chrome Lighthouse uses this path.
  {
    master: 'carousel-guest-moments.jpg',
    out: 'carousel-guest-moments.avif',
    width: 1280,
    format: 'avif',
    quality: 38,
  },
  {
    master: 'carousel-guest-moments.jpg',
    out: 'carousel-guest-moments-960.avif',
    width: 1280,
    format: 'avif',
    quality: 38,
  },
  // WebP fallback (non-AVIF browsers) — 1100w keeps fallback under ~140 KiB.
  {
    master: 'carousel-guest-moments.jpg',
    out: 'carousel-guest-moments.webp',
    width: 1100,
    format: 'webp',
    quality: 52,
  },
  {
    master: 'carousel-guest-moments.jpg',
    out: 'carousel-guest-moments-960.webp',
    width: 1100,
    format: 'webp',
    quality: 52,
  },
  // Other carousel slides (lazy after first).
  {
    master: 'carousel-safari-guests.jpg',
    out: 'carousel-safari-guests.webp',
    width: 960,
    format: 'webp',
    quality: 55,
  },
  {
    master: 'carousel-dambulla-guests.png',
    out: 'carousel-dambulla-guests.webp',
    width: 1024,
    format: 'webp',
    quality: 68,
  },
  {
    master: 'carousel-yala-leopard.jpg',
    out: 'carousel-yala-leopard.webp',
    width: 1280,
    format: 'webp',
    quality: 64,
  },
  {
    master: 'carousel-nine-arch-ella.jpg',
    out: 'carousel-nine-arch-ella.webp',
    width: 1280,
    format: 'webp',
    quality: 48,
  },
];

async function encode(job) {
  const masterPath = path.join(HERO, job.master);
  const outPath = path.join(HERO, job.out);
  if (!fs.existsSync(masterPath)) {
    throw new Error(`Missing master: ${job.master}`);
  }

  const oldSize = fs.existsSync(outPath) ? fs.statSync(outPath).size : 0;
  const pipeline = sharp(masterPath)
    .rotate()
    .resize({
      width: job.width,
      withoutEnlargement: true,
      kernel: sharp.kernel.lanczos3,
    })
    .sharpen({ sigma: 0.55, m1: 0.7, m2: 0.35 });

  const outBuf =
    job.format === 'avif'
      ? await pipeline
          .avif({
            quality: job.quality,
            effort: 6,
            chromaSubsampling: '4:2:0',
          })
          .toBuffer()
      : await pipeline
          .webp({
            quality: job.quality,
            effort: 5,
            smartSubsample: true,
          })
          .toBuffer();

  const meta = await sharp(outBuf).metadata();
  const tmp = `${outPath}.tmp`;
  fs.writeFileSync(tmp, outBuf);
  fs.renameSync(tmp, outPath);

  console.log(
    `${job.out}: ${meta.width}x${meta.height} | ${(oldSize / 1024).toFixed(1)} → ${(outBuf.length / 1024).toFixed(1)} KiB (q${job.quality} ${job.format})`,
  );
}

async function run() {
  for (const job of jobs) {
    await encode(job);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
