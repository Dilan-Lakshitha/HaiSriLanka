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
  // CJK packs far more meaning per character: a 19-char Chinese sentence is a
  // full translation, not a stub. Latin scripts keep the 24-char floor.
  const minLength = lang === 'zh' || lang === 'ja' ? 8 : 24;
  if (local.length < minLength) {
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

/* ------------------------------------------------------------------ */
/* Shared page resolution: middleware (runtime) + build scripts (disk) */
/* ------------------------------------------------------------------ */

export const SEO_KEY_BY_HUB = {
  '': 'home',
  about: 'about',
  contact: 'contact',
  destinations: 'destinations',
  'sri-lanka-tours': 'toursHub',
  'day-tours': 'dayTours',
  'day-tour': 'dayTours',
  'multi-day-tours': 'multiDayTours',
  'multi-day-tour': 'multiDayTours',
  'things-to-do': 'thingsToDo',
  blog: 'blog',
  reviews: 'reviews',
  faq: 'faq',
  privacy: 'privacy',
  terms: 'terms',
  'travel-guide': 'travelGuide',
  'not-found': 'notFound',
};

export function seoPack(i18n, lang, key) {
  const fromLang = i18n[lang]?.seo?.[key];
  const fromEn = i18n.en?.seo?.[key];
  return {
    title: fromLang?.title || fromEn?.title || 'Hai Sri Lanka Tours | Private Sri Lanka Travel',
    description:
      fromLang?.description || fromEn?.description || 'Private Sri Lanka tours with Hai Sri Lanka.',
  };
}

const LIST_SOURCES = {
  destinations: ['/assets/json/destinations.json', 'destinations.json'],
  'things-to-do': ['/assets/json/experiences.json', 'experiences.json'],
  blog: ['/assets/json/blogs.json', 'blogs.json'],
};

/**
 * Resolves title/body/localized for one locale URL.
 * `loadJson(path)` takes a site path like /assets/json/blogs.json and returns parsed JSON or null.
 * Returns { found:false } when the slug does not exist / is a draft / is explicitly noindex.
 *
 * The SAME function feeds the build-time index manifest (seo-index.json) and the
 * middleware crawl block, so sitemap, headers, HTML and Angular can never disagree.
 */
export async function resolvePageContent(lang, rest, { loadJson, i18n }) {
  const hub = rest ? rest.split('/')[0] : '';
  const slug = rest.includes('/') ? rest.split('/')[1] : '';
  const key = SEO_KEY_BY_HUB[hub] || 'home';
  const pack = seoPack(i18n, lang, key);

  if (slug && (hub === 'day-tour' || hub === 'multi-day-tour')) {
    return resolveTour(lang, hub, slug, pack, loadJson);
  }
  if (slug && LIST_SOURCES[hub]) {
    const [listPath, localeFile] = LIST_SOURCES[hub];
    return resolveListEntity(
      lang,
      hub,
      slug,
      pack,
      loadJson,
      listPath,
      `/assets/json/locales/${lang}/${localeFile}`,
    );
  }

  const enPack = seoPack(i18n, 'en', key);
  return {
    found: true,
    title: pack.title,
    description: pack.description,
    h1: pack.title.split('|')[0].trim(),
    body: pack.description,
    bullets: [],
    localized: isLocalizedText(lang, pack.description, enPack.description),
    kind: 'WebPage',
  };
}

async function resolveTour(lang, hub, slug, pack, loadJson) {
  const base = await loadJson(`/assets/json/tours/items/${slug}.json`);
  if (!base || base.status === 'draft' || base.seo?.noIndex === true) {
    return { found: false, ...stub(pack) };
  }
  const overlay =
    lang === 'en' ? null : await loadJson(`/assets/json/locales/${lang}/tours/items/${slug}.json`);
  const title =
    overlay?.seoTitle || overlay?.title || base.seoTitle || base.seo?.metaTitle || base.title;
  const description =
    overlay?.metaDescription ||
    overlay?.shortDescription ||
    base.metaDescription ||
    base.seo?.metaDescription ||
    base.shortDescription ||
    pack.description;
  const body =
    overlay?.overview || overlay?.description || base.overview || base.description || description;
  const enBody = base.overview || base.description || base.metaDescription || '';
  const bullets = (overlay?.highlights || base.highlights || [])
    .slice(0, 6)
    .map((h) => (typeof h === 'string' ? h : h?.title))
    .filter(Boolean);
  return {
    found: true,
    title,
    description,
    h1: title,
    body,
    bullets,
    localized: isLocalizedText(lang, body, enBody),
    kind: 'Product',
  };
}

async function resolveListEntity(lang, hub, slug, pack, loadJson, listPath, localeListPath) {
  const list = (await loadJson(listPath)) || [];
  const base = Array.isArray(list) ? list.find((item) => item.slug === slug) : null;
  if (!base || (base.status && base.status !== 'published') || base.seo?.noIndex === true) {
    return { found: false, ...stub(pack) };
  }
  let overlay = null;
  if (lang !== 'en') {
    const localeList = (await loadJson(localeListPath)) || [];
    overlay = Array.isArray(localeList) ? localeList.find((item) => item.slug === slug) : null;
  }
  const title = overlay?.seo?.metaTitle || overlay?.title || base.seo?.metaTitle || base.title;
  const description =
    overlay?.seo?.metaDescription ||
    overlay?.shortDescription ||
    overlay?.description ||
    base.seo?.metaDescription ||
    base.shortDescription ||
    base.description ||
    pack.description;
  const body =
    overlay?.description || overlay?.content || base.description || base.content || description;
  const enBody = base.description || base.content || base.shortDescription || '';
  const bullets = (overlay?.highlights || base.highlights || [])
    .slice(0, 6)
    .map((b) => (typeof b === 'string' ? b : b?.title))
    .filter(Boolean);
  return {
    found: true,
    title,
    description: typeof description === 'string' ? description : pack.description,
    h1: title,
    body: typeof body === 'string' ? body : String(description || ''),
    bullets,
    localized: isLocalizedText(
      lang,
      typeof body === 'string' ? body : '',
      typeof enBody === 'string' ? enBody : '',
    ),
    kind: hub === 'blog' ? 'Article' : 'TouristAttraction',
  };
}

function stub(pack) {
  return {
    title: pack.title,
    description: pack.description,
    h1: pack.title.split('|')[0].trim(),
    body: pack.description,
    bullets: [],
    localized: false,
    kind: null,
  };
}

/**
 * Index manifest lookup. `manifest.pages[rest]` lists the locales whose version of
 * that page is indexable (translated). Missing path → not an indexable page at all.
 */
export function indexableLocalesFor(manifest, rest) {
  const list = manifest?.pages?.[rest];
  return Array.isArray(list) ? list : null;
}
