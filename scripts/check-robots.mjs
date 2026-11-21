/**
 * Regression guard for indexing issues:
 * - Public pages must send index,follow (meta + X-Robots-Tag)
 * - Public pages must include first-byte crawl content (#hsl-seo-crawl) + canonical
 * - Legacy HTML / apex must single-hop 308 to absolute www URLs
 *
 *   npm run check:robots
 *   node scripts/check-robots.mjs https://www.haisrilanka.com
 */
import { shouldNoIndex, LEGACY_HTML } from '../seo-indexability.js';

const SITE = (process.argv[2] || 'https://www.haisrilanka.com').replace(/\/$/, '');

const MUST_INDEX = [
  '/en',
  '/en/about',
  '/en/faq',
  '/en/privacy',
  '/en/terms',
  '/sv/faq',
  '/sv/sri-lanka-tours',
  '/it/about',
  '/es/multi-day-tour/8-days-wilpattu-to-coast',
  '/es/destinations/arugam-bay',
  '/sv/multi-day-tour/12-days-sri-lanka-explorer',
  '/en/multi-day-tours',
  '/de/privacy',
];

const MUST_NOINDEX = ['/en/travel-guide', '/en/not-found'];

const MUST_REDIRECT = [
  ...Object.keys(LEGACY_HTML),
  // Covered by vercel host redirect + middleware
];

function robotsFromHtml(html) {
  const m =
    html.match(/<meta[^>]+name=["']robots["'][^>]*content=["']([^"']+)["'][^>]*>/i) ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*name=["']robots["'][^>]*>/i);
  return (m?.[1] || '').toLowerCase().replace(/\s+/g, '');
}

/** Resolve Location to absolute www URL (Vercel may relativize same-host redirects). */
function resolveWwwLocation(location, requestBase = SITE) {
  const raw = String(location || '').trim();
  if (!raw) return '';
  try {
    return new URL(raw, requestBase).href;
  } catch {
    return raw;
  }
}

async function probe(path, base = SITE) {
  const res = await fetch(`${base}${path}`, {
    redirect: 'manual',
    headers: {
      'user-agent':
        'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    },
  });
  const xRobots = (res.headers.get('x-robots-tag') || '').toLowerCase();
  const locationRaw = res.headers.get('location') || '';
  const refresh = res.headers.get('refresh') || '';
  const location = resolveWwwLocation(locationRaw, base);
  let html = '';
  let meta = '';
  if (res.status === 200 || res.status === 404) {
    html = await res.text();
    meta = robotsFromHtml(html);
  }
  return { path, status: res.status, xRobots, meta, location, locationRaw, refresh, html };
}

function assertIndexable(result) {
  const errors = [];
  if (result.status !== 200) {
    errors.push(`expected 200, got ${result.status}`);
  }
  if (result.xRobots.includes('noindex')) {
    errors.push(`X-Robots-Tag is noindex: ${result.xRobots}`);
  }
  if (result.meta.includes('noindex')) {
    errors.push(`meta robots is noindex: ${result.meta}`);
  }
  if (!result.meta.includes('index') && !result.xRobots.includes('index')) {
    errors.push('missing index directive');
  }
  if (!result.html.includes('rel="canonical"') && !result.html.includes("rel='canonical'")) {
    errors.push('missing canonical');
  }
  if (!result.html.includes('data-hsl-seo-crawl="1"')) {
    errors.push('missing first-byte crawl content (#hsl-seo-crawl)');
  }
  if (!result.html.includes('<h1>')) {
    errors.push('missing H1 in first HTML');
  }
  return errors;
}

function assertNoIndex(result) {
  const errors = [];
  const tagged =
    result.xRobots.includes('noindex') || result.meta.includes('noindex');
  if (!tagged) {
    errors.push('expected noindex in header or meta');
  }
  return errors;
}

function assertRedirect(result) {
  const errors = [];
  if (result.status < 300 || result.status >= 400) {
    errors.push(`expected redirect, got ${result.status}`);
  }
  const loc = result.location || '';
  if (!loc.startsWith('https://www.haisrilanka.com/')) {
    errors.push(
      `expected absolute www Location, got "${result.locationRaw || loc}"`,
    );
  }
  if (/\.html($|\?)/i.test(loc)) {
    errors.push(`redirect target still ends with .html: ${loc}`);
  }
  return errors;
}

/**
 * Apex→www is often a Vercel *domain* redirect (preserves path, including .html).
 * That hop cannot be overridden from vercel.json. Require www host, and if the
 * first Location still ends in .html, the next hop on www must be a clean URL.
 */
async function assertApexRedirect(result) {
  const errors = [];
  if (result.status < 300 || result.status >= 400) {
    errors.push(`expected redirect, got ${result.status}`);
  }
  const loc = result.location || '';
  if (!loc.startsWith('https://www.haisrilanka.com/')) {
    errors.push(
      `expected www Location, got "${result.locationRaw || loc}"`,
    );
    return errors;
  }
  if (!/\.html($|\?)/i.test(loc)) {
    return errors;
  }
  const wwwUrl = new URL(loc);
  const second = await probe(`${wwwUrl.pathname}${wwwUrl.search}`);
  const secondErrors = assertRedirect(second);
  if (secondErrors.length) {
    errors.push(
      `apex kept .html (${loc}); www follow-up failed: ${secondErrors.join('; ')}`,
    );
  }
  return errors;
}

async function main() {
  for (const path of MUST_INDEX) {
    const rest = path.match(/^\/[a-z]{2}$/)
      ? ''
      : path.replace(/^\/[a-z]{2}\//, '');
    if (shouldNoIndex(rest)) {
      console.error(`POLICY FAIL: ${path} (rest="${rest}") marked noindex`);
      process.exitCode = 1;
    }
  }

  const failures = [];

  for (const path of MUST_INDEX) {
    const result = await probe(path);
    const errors = assertIndexable(result);
    if (errors.length) {
      failures.push({ ...result, errors });
    } else {
      console.log(`OK index  ${path}`);
    }
  }

  for (const path of MUST_NOINDEX) {
    const result = await probe(path);
    const errors = assertNoIndex(result);
    if (path === '/en/not-found' && result.status !== 404) {
      errors.push(`expected HTTP 404, got ${result.status}`);
    }
    if (errors.length) {
      failures.push({ ...result, errors });
    } else {
      console.log(`OK noindex ${path} (${result.status})`);
    }
  }

  for (const path of MUST_REDIRECT) {
    const result = await probe(path);
    const errors = assertRedirect(result);
    if (errors.length) {
      failures.push({ ...result, errors });
    } else {
      console.log(`OK redirect ${path} → ${result.location}`);
    }
  }

  // Apex must move to www; .html may survive the platform host hop, then clean on www.
  for (const path of ['/', '/index.html', '/en/blog']) {
    const result = await probe(path, 'https://haisrilanka.com');
    const errors = await assertApexRedirect(result);
    if (errors.length) {
      failures.push({ ...result, path: `apex${path}`, errors });
    } else {
      console.log(`OK apex    ${path} → ${result.location}`);
    }
  }

  // UI tab query must redirect to clean canonical (GSC "Alternate page with proper canonical").
  {
    const result = await probe('/it/sri-lanka-tours?tab=multi-day');
    const errors = [];
    if (result.status < 300 || result.status >= 400) {
      errors.push(`expected redirect for ?tab=, got ${result.status}`);
    }
    if (!String(result.location).includes('/it/sri-lanka-tours')) {
      errors.push(`bad redirect target: ${result.location}`);
    }
    if (String(result.location).includes('tab=')) {
      errors.push(`redirect still contains tab=: ${result.location}`);
    }
    if (errors.length) failures.push({ ...result, errors });
    else console.log(`OK strip   ?tab= → ${result.location}`);
  }

  // Legacy HTML + apex must be single-hop absolute www redirects (GSC "Page with redirect").
  for (const [path, expect] of [
    ['/dayTours.html', 'https://www.haisrilanka.com/en/day-tours'],
    ['/destination.html', 'https://www.haisrilanka.com/en/destinations'],
    ['/index.html', 'https://www.haisrilanka.com/en'],
  ]) {
    const result = await probe(path);
    const errors = assertRedirect(result);
    if (!String(result.location).startsWith(expect)) {
      errors.push(`expected ${expect}*, got ${result.location}`);
    }
    if (errors.length) failures.push({ ...result, errors });
    else console.log(`OK legacy  ${path} → ${result.location}`);
  }

  if (failures.length) {
    console.error('\nFAILED:');
    for (const f of failures) {
      console.error(`- ${f.path}: ${f.errors.join('; ')}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log('\nAll robots / crawl-content checks passed.');
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
