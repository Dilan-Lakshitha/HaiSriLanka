import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const SITE_URL = process.env.PUBLIC_SITE_URL || 'https://www.haisrilanka.com';
const ROOT = process.cwd();
const PUBLIC = join(ROOT, 'public');
const LOCALES_PATH = join(ROOT, 'src/assets/language/locales.json');
const TODAY = new Date().toISOString().slice(0, 10);

/**
 * URLs come ONLY from src/assets/json/seo-index.json (built by build-seo-index.mjs).
 * That is the same file the middleware and Angular use for robots/canonical/hreflang,
 * so a sitemap can never list a URL that the page itself marks noindex or canonical-to-EN.
 */
const SEO_INDEX_PATH = join(ROOT, 'src/assets/json/seo-index.json');

function loadSeoIndex() {
  if (!existsSync(SEO_INDEX_PATH)) {
    console.error('generate-sitemaps: missing seo-index.json. Run `npm run seo:index` first.');
    process.exit(1);
  }
  return JSON.parse(readFileSync(SEO_INDEX_PATH, 'utf8'));
}

function loadLocales() {
  if (!existsSync(LOCALES_PATH)) {
    return [{ code: 'en', enabled: true, hreflang: 'en' }];
  }
  const data = JSON.parse(readFileSync(LOCALES_PATH, 'utf8'));
  return data.locales.filter((l) => l.enabled);
}

function hrefFor(lang, path) {
  return path ? `${SITE_URL}/${lang}/${path}` : `${SITE_URL}/${lang}`;
}

function urlEntry(lang, path, siblings) {
  const loc = hrefFor(lang, path);
  // hreflang only between versions that are themselves indexable.
  const links = siblings.map(
    (l) =>
      `    <xhtml:link rel="alternate" hreflang="${l.hreflang || l.code}" href="${hrefFor(l.code, path)}"/>`,
  );
  links.push(
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${hrefFor('en', path)}"/>`,
  );
  // Only www canonicals — never apex or legacy .html (those 308 away).
  return `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${TODAY}</lastmod>\n${links.join('\n')}\n  </url>`;
}

const locales = loadLocales();
const seoIndex = loadSeoIndex();
mkdirSync(PUBLIC, { recursive: true });

const indexEntries = [];
let total = 0;
for (const locale of locales) {
  const urls = [];
  for (const [path, langs] of Object.entries(seoIndex.pages)) {
    if (!langs.includes(locale.code)) continue;
    const siblings = locales.filter((l) => langs.includes(l.code));
    urls.push(urlEntry(locale.code, path, siblings));
  }
  if (!urls.length) continue;
  total += urls.length;
  const fileName = `sitemap-${locale.code}.xml`;
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
  writeFileSync(join(PUBLIC, fileName), xml);
  indexEntries.push(`  <sitemap>\n    <loc>${SITE_URL}/${fileName}</loc>\n  </sitemap>`);
}

const index = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${indexEntries.join('\n')}\n</sitemapindex>\n`;
writeFileSync(join(PUBLIC, 'sitemap-index.xml'), index);

console.log(
  `Generated sitemaps for ${indexEntries.length} locales (${total} indexable URLs) from seo-index.json.`,
);
