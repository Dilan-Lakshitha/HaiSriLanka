/**
 * Live regression guard for Search Console "Excluded by noindex", "Page with redirect"
 * and "Google chose different canonical" reports.
 *
 * Every URL in the sitemaps must:
 *   - answer 200 directly (no redirect)
 *   - send index,follow (X-Robots-Tag and meta robots)
 *   - declare itself as canonical
 *   - only list hreflang alternates that are themselves in the sitemaps
 *
 *   npm run check:sitemap
 *   node scripts/check-sitemap.mjs https://www.haisrilanka.com
 */
const SITE = (process.argv[2] || 'https://www.haisrilanka.com').replace(/\/$/, '');
const UA = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

async function text(url) {
  const res = await fetch(url, { headers: { 'user-agent': UA } });
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return res.text();
}

function locs(xml) {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
}

async function collectUrls() {
  const robots = await text(`${SITE}/robots.txt`);
  const roots = [...robots.matchAll(/^Sitemap:\s*(\S+)/gim)].map((m) => m[1]);
  const urls = new Set();
  const queue = [...roots];
  while (queue.length) {
    const sm = queue.shift();
    const xml = await text(sm.replace('https://www.haisrilanka.com', SITE));
    if (xml.includes('<sitemapindex')) queue.push(...locs(xml));
    else locs(xml).forEach((u) => urls.add(u));
  }
  return urls;
}

async function check(url, all) {
  const res = await fetch(url.replace('https://www.haisrilanka.com', SITE), {
    redirect: 'manual',
    headers: { 'user-agent': UA },
  });
  const errors = [];
  if (res.status !== 200) {
    errors.push(`status ${res.status}${res.headers.get('location') ? ` → ${res.headers.get('location')}` : ''}`);
    return errors;
  }
  const html = await res.text();
  const xr = (res.headers.get('x-robots-tag') || '').replace(/\s+/g, '');
  if (xr.includes('noindex')) errors.push(`X-Robots-Tag ${xr}`);
  const meta = (html.match(/<meta[^>]+name=["']robots["'][^>]*content=["']([^"']+)/i) || [])[1] || '';
  if (meta.includes('noindex')) errors.push(`meta robots ${meta}`);
  const canon = (html.match(/<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)/i) || [])[1];
  if (canon !== url) errors.push(`canonical ${canon}`);
  for (const m of html.matchAll(/<link[^>]+hreflang=["']([^"']+)["'][^>]*href=["']([^"']+)/gi)) {
    if (m[1] !== 'x-default' && !all.has(m[2])) errors.push(`hreflang ${m[1]} → ${m[2]} not in sitemap`);
  }
  return errors;
}

const all = await collectUrls();
const list = [...all];
const failures = [];
const CONCURRENCY = 8;
for (let i = 0; i < list.length; i += CONCURRENCY) {
  const batch = list.slice(i, i + CONCURRENCY);
  const results = await Promise.all(batch.map((u) => check(u, all).catch((e) => [String(e)])));
  results.forEach((errs, j) => errs.length && failures.push([batch[j], errs]));
}

if (failures.length) {
  console.error(`check:sitemap FAILED — ${failures.length} of ${list.length} sitemap URLs send mixed signals:`);
  for (const [u, errs] of failures.slice(0, 50)) console.error(`  ${u}\n    ${errs.join('\n    ')}`);
  process.exit(1);
}
console.log(`check:sitemap OK — ${list.length} sitemap URLs are 200, index,follow, self-canonical.`);
