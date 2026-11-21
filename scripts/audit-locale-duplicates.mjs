/**
 * Finds locale overlays that are still English stubs.
 * Those URLs cause GSC: "Duplicate, Google chose different canonical than user".
 *
 *   node scripts/audit-locale-duplicates.mjs
 */
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { isLocalizedText } from '../seo-indexability.js';

const ROOT = join(process.cwd(), 'src/assets/json');
const LOCALES_DIR = join(ROOT, 'locales');
const failures = [];

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (name.endsWith('.json')) out.push(full);
  }
  return out;
}

function sampleText(item) {
  return (
    item.description ||
    item.content ||
    item.overview ||
    item.shortDescription ||
    item.excerpt ||
    item.title ||
    item.seoTitle ||
    item.seo?.metaTitle ||
    ''
  );
}

const SKIP = /(^|\/)(faq|company|home|tours\/lists)\.json$/i;

for (const lang of readdirSync(LOCALES_DIR)) {
  const langDir = join(LOCALES_DIR, lang);
  if (!statSync(langDir).isDirectory()) continue;
  for (const file of walk(langDir)) {
    const rel = file.replace(process.cwd() + '\\', '').replace(process.cwd() + '/', '');
    if (SKIP.test(rel.replace(/\\/g, '/'))) continue;
    const data = JSON.parse(readFileSync(file, 'utf8'));
    const items = Array.isArray(data) ? data : data?.slug ? [data] : [];
    for (const item of items) {
      if (!item?.slug) continue;
      const text = sampleText(item);
      if (!text || !isLocalizedText(lang, text)) {
        failures.push({ lang, file: rel, slug: item.slug });
      }
    }
  }
}

if (!failures.length) {
  console.log('OK: no English-stub locale overlays detected.');
  process.exit(0);
}

console.error(`Found ${failures.length} untranslated locale stubs:`);
for (const f of failures.slice(0, 80)) {
  console.error(`- [${f.lang}] ${f.slug} ← ${f.file}`);
}
if (failures.length > 80) console.error(`...and ${failures.length - 80} more`);
process.exitCode = 1;
