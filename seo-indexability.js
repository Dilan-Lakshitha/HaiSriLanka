/**
 * Single source of truth for which URL paths may be indexed.
 * Used by Vercel middleware (first HTML byte + X-Robots-Tag).
 * Keep in sync with public routes in feature-routes.ts / sitemaps.
 *
 * Google rule: never send noindex in the first HTML for pages you want indexed.
 * JS cannot reliably "undo" a first-byte noindex.
 */

export const INDEXABLE_HUBS = new Set([
  '',
  'about',
  'contact',
  'destinations',
  'sri-lanka-tours',
  'day-tours',
  'multi-day-tours',
  'things-to-do',
  'blog',
  'reviews',
  'faq',
  'privacy',
  'terms',
]);

/** Detail URL prefixes that are indexable when followed by a valid slug. */
export const INDEXABLE_DETAIL_HUBS = new Set([
  'destinations',
  'things-to-do',
  'day-tour',
  'multi-day-tour',
  'blog',
]);

/** Always noindex (stubs, checkout, dedicated 404). */
export const NOINDEX_PREFIXES = ['booking', 'travel-guide', 'not-found'];

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Old static HTML → canonical modern paths (308, single hop to www).
 * Keys must be lowercase; middleware lowercases the request path.
 */
export const LEGACY_HTML = {
  '/index.html': '/en',
  '/index.csr.html': '/en',
  '/yalpanam.html': '/en',
  '/tour.html': '/en/sri-lanka-tours',
  '/tours.html': '/en/sri-lanka-tours',
  '/packages.html': '/en/multi-day-tours',
  '/services.html': '/en',
  '/about.html': '/en/about',
  '/booking.html': '/en/contact',
  '/gallery.html': '/en',
  '/contact.html': '/en/contact',
  '/faq.html': '/en/faq',
  '/daytours.html': '/en/day-tours',
  '/daytour.html': '/en/day-tours',
  '/destination.html': '/en/destinations',
  '/destinations.html': '/en/destinations',
  '/multidaytours.html': '/en/multi-day-tours',
  '/multi-day-tours.html': '/en/multi-day-tours',
  '/eightdaystours.html': '/en/multi-day-tours',
  '/classicsrilanka.html': '/en/multi-day-tours',
  '/fifteendaystours.html': '/en/multi-day-tours',
  '/fivetours.html': '/en/multi-day-tours',
  '/fivedaystours.html': '/en/multi-day-tours',
};

/** Hub links injected into first-byte HTML so crawlers see a real internal graph. */
export const CRAWL_NAV = [
  { path: '', labelKey: 'home' },
  { path: 'sri-lanka-tours', labelKey: 'tours' },
  { path: 'day-tours', labelKey: 'dayTours' },
  { path: 'multi-day-tours', labelKey: 'multiDayTours' },
  { path: 'destinations', labelKey: 'destinations' },
  { path: 'things-to-do', labelKey: 'experiences' },
  { path: 'blog', labelKey: 'blog' },
  { path: 'reviews', labelKey: 'reviews' },
  { path: 'about', labelKey: 'about' },
  { path: 'contact', labelKey: 'contact' },
  { path: 'faq', labelKey: 'faq' },
];

export function isIndexablePath(rest) {
  if (INDEXABLE_HUBS.has(rest)) {
    return true;
  }
  const [hub, slug, extra] = rest.split('/');
  if (!hub || !slug || extra || !INDEXABLE_DETAIL_HUBS.has(hub)) {
    return false;
  }
  return SLUG_RE.test(slug);
}

export function shouldNoIndex(rest) {
  if (NOINDEX_PREFIXES.some((p) => rest === p || rest.startsWith(`${p}/`))) {
    return true;
  }
  return !isIndexablePath(rest);
}

/** Query keys that must never create a second indexable URL (UI state only). */
export const STRIP_QUERY_PARAMS = ['tab', 'duration'];

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .trim();
}

/**
 * True when locale body/title is genuinely localized (not an English stub).
 * Google treats untranslated locale URLs as duplicates and picks EN as canonical.
 */
export function isLocalizedText(lang, text, enText = '') {
  if (!lang || lang === 'en') {
    return true;
  }
  const local = String(text || '').trim();
  const english = String(enText || '').trim();
  if (local.length < 24) {
    return false;
  }
  const localNorm = normalizeText(local);
  const englishNorm = normalizeText(english);
  if (englishNorm && localNorm === englishNorm) {
    return false;
  }
  if (lang === 'ru') {
    return /[\u0400-\u04FF]/.test(local);
  }
  if (lang === 'zh' || lang === 'ja') {
    return /[\u3040-\u30FF\u4E00-\u9FFF]/.test(local);
  }
  // Latin locales: require clear divergence from the English source when available.
  if (englishNorm && localNorm.length > 40) {
    const shorter = Math.min(localNorm.length, englishNorm.length);
    let same = 0;
    for (let i = 0; i < shorter; i += 1) {
      if (localNorm[i] === englishNorm[i]) same += 1;
    }
    const similarity = same / Math.max(localNorm.length, englishNorm.length);
    if (similarity >= 0.82) {
      return false;
    }
  }
  return localNorm !== englishNorm;
}
