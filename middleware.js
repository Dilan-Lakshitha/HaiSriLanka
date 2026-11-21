/**
 * Unique first-byte HTML per URL for Googlebot (canonical / hreflang / lang / body).
 * Also 308 spaced/legacy aliases so junk paths are not indexed as duplicates.
 *
 * Permanent SEO contract:
 * - Public pages: index,follow in first HTML + X-Robots-Tag
 * - Public pages: real H1 + copy + internal links in first HTML (not empty SPA shell)
 * - Junk/legacy/apex: single-hop 308 to https://www.haisrilanka.com/...
 */
import de from './src/assets/i18n/de.json';
import en from './src/assets/i18n/en.json';
import es from './src/assets/i18n/es.json';
import fr from './src/assets/i18n/fr.json';
import it from './src/assets/i18n/it.json';
import ja from './src/assets/i18n/ja.json';
import nl from './src/assets/i18n/nl.json';
import pl from './src/assets/i18n/pl.json';
import ru from './src/assets/i18n/ru.json';
import sv from './src/assets/i18n/sv.json';
import zh from './src/assets/i18n/zh.json';
import {
  CRAWL_NAV,
  INDEXABLE_DETAIL_HUBS,
  LEGACY_HTML,
  STRIP_QUERY_PARAMS,
  isLocalizedText,
  shouldNoIndex,
} from './seo-indexability.js';

const SITE_URL = 'https://www.haisrilanka.com';

const I18N = { de, en, es, fr, it, ja, nl, pl, ru, sv, zh };

const LOCALES = [
  { code: 'en', hreflang: 'en' },
  { code: 'de', hreflang: 'de' },
  { code: 'fr', hreflang: 'fr' },
  { code: 'es', hreflang: 'es' },
  { code: 'it', hreflang: 'it' },
  { code: 'nl', hreflang: 'nl' },
  { code: 'pl', hreflang: 'pl' },
  { code: 'sv', hreflang: 'sv' },
  { code: 'ru', hreflang: 'ru' },
  { code: 'ja', hreflang: 'ja' },
  { code: 'zh', hreflang: 'zh-Hans' },
];

const LOCALE_CODES = new Set(LOCALES.map((l) => l.code));

const SEO_KEY_BY_HUB = {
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

const OG_LOCALE = {
  en: 'en_US',
  de: 'de_DE',
  fr: 'fr_FR',
  es: 'es_ES',
  it: 'it_IT',
  nl: 'nl_NL',
  pl: 'pl_PL',
  sv: 'sv_SE',
  ru: 'ru_RU',
  ja: 'ja_JP',
  zh: 'zh_CN',
};

const SPACE_ALIASES = {
  'multi day tours': 'multi-day-tours',
  'day tours': 'day-tours',
  'things to do': 'things-to-do',
  'sri lanka tours': 'sri-lanka-tours',
  'travel guide': 'travel-guide',
};

export const config = {
  matcher: [
    '/((?!api/|assets/)(?!.*\\.(?:js|css|mjs|map|png|jpe?g|webp|avif|gif|svg|ico|woff2?|ttf|xml|txt|json|webmanifest)$).*)',
  ],
};

const CANONICAL_HOST = 'www.haisrilanka.com';

export default async function middleware(request) {
  const url = new URL(request.url);
  let pathname = decodeURIComponent(url.pathname || '/');
  const search = url.search || '';
  const host = requestHost(request, url);
  const isApexOrWww =
    host === CANONICAL_HOST || host === 'haisrilanka.com';

  if (pathname.startsWith('/api/') || pathname.startsWith('/assets/')) {
    return;
  }

  // Internal shell fetch from this middleware — do not 308 /index.html or the SPA shell 404s.
  if (
    (pathname === '/index.html' || pathname === '/index.csr.html') &&
    request.headers.get('x-hsl-shell') === '1'
  ) {
    return;
  }

  const nextPath = resolveCanonicalPath(pathname);
  if (nextPath === null) {
    return;
  }

  // Strip UI-only query params (?tab=, ?duration=) so Google never treats them as indexable variants.
  const cleanedQuery = stripUiQueryParams(search);
  const hostNeedsWww = isApexOrWww && host !== CANONICAL_HOST;
  if (
    nextPath !== pathname ||
    hostNeedsWww ||
    cleanedQuery.changed
  ) {
    return redirectTo(nextPath, cleanedQuery.search, cleanedQuery.hash);
  }

  const parsed = parsePath(pathname);
  const isNotFoundPage = parsed.rest === 'not-found';
  const pathBlocked = shouldNoIndex(parsed.rest);

  const indexRes = await fetch(new URL('/index.html', request.url), {
    headers: { 'x-hsl-shell': '1' },
  });
  if (!indexRes.ok) {
    return;
  }

  const content = await resolvePageContent(request, parsed.lang, parsed.rest);
  // Untranslated locale pages: agree with Google — canonical to EN (clears GSC conflict).
  const localized = content.localized !== false;
  const noIndex = pathBlocked || (!localized && parsed.lang !== 'en');
  const indexable = !noIndex;
  const canonicalLang = localized || parsed.lang === 'en' ? parsed.lang : 'en';
  const canonicalPath = parsed.rest
    ? `/${canonicalLang}/${parsed.rest}`
    : `/${canonicalLang}`;

  let html = await indexRes.text();
  html = injectDocument(html, {
    lang: parsed.lang,
    rest: parsed.rest,
    title: content.title,
    description: content.description,
    h1: content.h1,
    body: content.body,
    bullets: content.bullets,
    jsonLd: content.jsonLd,
    noIndex,
    indexable: !pathBlocked && localized,
    canonicalPath,
    emitHreflang: !pathBlocked && localized,
  });

  const headers = {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'public, max-age=0, must-revalidate',
    'content-language': parsed.lang === 'zh' ? 'zh-CN' : parsed.lang,
    'x-robots-tag': noIndex ? 'noindex, follow' : 'index, follow',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
  };
  const linkParts = [`<${SITE_URL}${canonicalPath}>; rel="canonical"`];
  if (!pathBlocked && localized) {
    for (const loc of LOCALES) {
      const href = parsed.rest
        ? `${SITE_URL}/${loc.code}/${parsed.rest}`
        : `${SITE_URL}/${loc.code}`;
      linkParts.push(`<${href}>; rel="alternate"; hreflang="${loc.hreflang}"`);
    }
    const xDefault = parsed.rest
      ? `${SITE_URL}/en/${parsed.rest}`
      : `${SITE_URL}/en`;
    linkParts.push(`<${xDefault}>; rel="alternate"; hreflang="x-default"`);
  }
  headers.link = linkParts.join(', ');

  return new Response(html, {
    status: isNotFoundPage ? 404 : 200,
    headers,
  });
}

function requestHost(request, url) {
  const raw =
    request.headers.get('x-forwarded-host') ||
    request.headers.get('host') ||
    url.hostname ||
    '';
  return raw.split(',')[0].trim().split(':')[0].toLowerCase();
}

/**
 * Always land on https://www.haisrilanka.com in a single hop.
 * Use absolute Location (never /en) so apex/http never chain incorrectly.
 * 301 = permanent for Google (Page with redirect → final www URL is indexed).
 */
function redirectTo(pathname, search, hash = '') {
  const path = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const location = `${SITE_URL}${path}${search || ''}${hash || ''}`;
  // Absolute URL required (GSC / check:robots). Response.redirect keeps a full URL;
  // also set Refresh in case a CDN relativizes Location on same-host hops.
  const res = Response.redirect(location, 301);
  const headers = new Headers(res.headers);
  headers.set('Location', location);
  headers.set('Refresh', `0;url=${location}`);
  return new Response(null, { status: 301, headers });
}

/** UI tabs must not create crawlable duplicates (?tab=multi-day → clean URL + #hash). */
function stripUiQueryParams(search) {
  if (!search) {
    return { changed: false, search: '', hash: '' };
  }
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  let hash = '';
  let changed = false;
  for (const key of STRIP_QUERY_PARAMS) {
    if (!params.has(key)) continue;
    const val = (params.get(key) || '').toLowerCase();
    if (val === 'day') hash = '#day';
    else if (val === 'multi-day' || val === 'multi') hash = '#multi-day';
    params.delete(key);
    changed = true;
  }
  if (!changed) {
    return { changed: false, search, hash: '' };
  }
  const next = params.toString();
  return { changed: true, search: next ? `?${next}` : '', hash };
}

/**
 * Returns the canonical pathname, or null to pass the request through (static files).
 */
function resolveCanonicalPath(pathname) {
  const lower = pathname.toLowerCase();

  if (lower === '/index.html' || lower === '/index.csr.html') {
    return '/en';
  }

  if (/\.html$/i.test(pathname)) {
    return LEGACY_HTML[lower] || '/en';
  }

  if (pathname.includes('.')) {
    return null;
  }

  if (pathname !== '/' && pathname.endsWith('/')) {
    return pathname.replace(/\/+$/, '') || '/';
  }

  if (pathname === '/') {
    return '/en';
  }

  const parsed = parsePath(pathname);

  if (parsed.unknownLocale) {
    return parsed.rest ? `/en/${parsed.rest}` : '/en';
  }

  if (!parsed.hasLang) {
    return `/en${pathname}`;
  }

  const cleanedRest = normalizeRest(parsed.rest);
  if (cleanedRest !== parsed.rest) {
    return cleanedRest ? `/${parsed.lang}/${cleanedRest}` : `/${parsed.lang}`;
  }

  return pathname;
}

function parsePath(pathname) {
  const parts = pathname === '/' ? [] : pathname.slice(1).split('/').filter(Boolean);
  const maybeLang = parts[0]?.toLowerCase();
  const hasLang = Boolean(maybeLang && LOCALE_CODES.has(maybeLang));
  const unknownLocale = Boolean(
    maybeLang && /^[a-z]{2}$/.test(maybeLang) && !LOCALE_CODES.has(maybeLang),
  );
  const lang = hasLang ? maybeLang : 'en';
  const restParts = hasLang || unknownLocale ? parts.slice(1) : parts;
  return { hasLang, unknownLocale, lang, rest: restParts.join('/'), restParts };
}

function normalizeRest(rest) {
  if (!rest) {
    return rest;
  }
  const decoded = rest.replace(/\+/g, ' ').replace(/_/g, '-');
  const spaced = decoded.replace(/\s+/g, ' ').trim().toLowerCase();
  if (SPACE_ALIASES[spaced]) {
    return SPACE_ALIASES[spaced];
  }
  return decoded.replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
}

function seoPack(lang, key) {
  const fromLang = I18N[lang]?.seo?.[key];
  const fromEn = I18N.en?.seo?.[key];
  return {
    title: fromLang?.title || fromEn?.title || 'Hai Sri Lanka Tours | Private Sri Lanka Travel',
    description:
      fromLang?.description ||
      fromEn?.description ||
      'Private Sri Lanka tours with Hai Sri Lanka.',
  };
}

function navLabel(lang, key) {
  return I18N[lang]?.nav?.[key] || I18N.en?.nav?.[key] || key;
}

async function fetchJson(request, path) {
  try {
    const res = await fetch(new URL(path, request.url));
    if (!res.ok) {
      return null;
    }
    return await res.json();
  } catch {
    return null;
  }
}

async function resolvePageContent(request, lang, rest) {
  const hub = rest ? rest.split('/')[0] : '';
  const slug = rest.includes('/') ? rest.split('/')[1] : '';
  const pack = seoPack(lang, SEO_KEY_BY_HUB[hub] || SEO_KEY_BY_HUB[''] || 'home');

  if (slug && (hub === 'day-tour' || hub === 'multi-day-tour')) {
    return resolveTourContent(request, lang, hub, slug, pack);
  }
  if (slug && hub === 'destinations') {
    return resolveListEntityContent(
      request,
      lang,
      slug,
      pack,
      '/assets/json/destinations.json',
      `/assets/json/locales/${lang}/destinations.json`,
      'destinations',
    );
  }
  if (slug && hub === 'things-to-do') {
    return resolveListEntityContent(
      request,
      lang,
      slug,
      pack,
      '/assets/json/experiences.json',
      `/assets/json/locales/${lang}/experiences.json`,
      'things-to-do',
    );
  }
  if (slug && hub === 'blog') {
    return resolveListEntityContent(
      request,
      lang,
      slug,
      pack,
      '/assets/json/blogs.json',
      `/assets/json/locales/${lang}/blogs.json`,
      'blog',
    );
  }

  const enPack = seoPack('en', SEO_KEY_BY_HUB[hub] || SEO_KEY_BY_HUB[''] || 'home');
  return {
    title: pack.title,
    description: pack.description,
    h1: pack.title.split('|')[0].trim(),
    body: pack.description,
    bullets: [],
    localized: isLocalizedText(lang, pack.description, enPack.description),
    jsonLd: buildWebPageJsonLd(lang, rest, pack.title, pack.description),
  };
}

async function resolveTourContent(request, lang, hub, slug, pack) {
  const base = await fetchJson(request, `/assets/json/tours/items/${slug}.json`);
  if (!base || base.status === 'draft') {
    return {
      title: pack.title,
      description: pack.description,
      h1: pack.title.split('|')[0].trim(),
      body: pack.description,
      bullets: [],
      localized: false,
      jsonLd: null,
    };
  }
  const overlay =
    lang === 'en'
      ? null
      : await fetchJson(request, `/assets/json/locales/${lang}/tours/items/${slug}.json`);
  const title =
    overlay?.seoTitle ||
    overlay?.title ||
    base.seoTitle ||
    base.seo?.metaTitle ||
    base.title;
  const description =
    overlay?.metaDescription ||
    overlay?.shortDescription ||
    base.metaDescription ||
    base.seo?.metaDescription ||
    base.shortDescription ||
    pack.description;
  const body =
    overlay?.overview ||
    overlay?.description ||
    base.overview ||
    base.description ||
    description;
  const enBody = base.overview || base.description || base.metaDescription || '';
  const localized = isLocalizedText(lang, body, enBody);
  const bullets = (overlay?.highlights || base.highlights || [])
    .slice(0, 6)
    .map((h) => (typeof h === 'string' ? h : h.title))
    .filter(Boolean);
  const canonicalLang = localized || lang === 'en' ? lang : 'en';
  const canonicalPath = `/${canonicalLang}/${hub}/${slug}`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: title,
    description,
    url: `${SITE_URL}${canonicalPath}`,
    brand: { '@type': 'Brand', name: 'Hai Sri Lanka Tours' },
  };
  return { title, description, h1: title, body, bullets, localized, jsonLd };
}

async function resolveListEntityContent(
  request,
  lang,
  slug,
  pack,
  listPath,
  localeListPath,
  hub,
) {
  const list = (await fetchJson(request, listPath)) || [];
  const base = Array.isArray(list) ? list.find((item) => item.slug === slug) : null;
  if (!base) {
    return {
      title: pack.title,
      description: pack.description,
      h1: pack.title.split('|')[0].trim(),
      body: pack.description,
      bullets: [],
      localized: false,
      jsonLd: null,
    };
  }
  let overlay = null;
  if (lang !== 'en') {
    const localeList = (await fetchJson(request, localeListPath)) || [];
    overlay = Array.isArray(localeList)
      ? localeList.find((item) => item.slug === slug)
      : null;
  }
  const title =
    overlay?.seo?.metaTitle ||
    overlay?.title ||
    base.seo?.metaTitle ||
    base.title;
  const description =
    overlay?.seo?.metaDescription ||
    overlay?.shortDescription ||
    overlay?.description ||
    base.seo?.metaDescription ||
    base.shortDescription ||
    base.description ||
    pack.description;
  const body =
    overlay?.description ||
    overlay?.content ||
    base.description ||
    base.content ||
    description;
  const enBody = base.description || base.content || base.shortDescription || '';
  const localized = isLocalizedText(
    lang,
    typeof body === 'string' ? body : '',
    typeof enBody === 'string' ? enBody : '',
  );
  const bullets = (overlay?.highlights || base.highlights || []).slice(0, 6).filter(Boolean);
  const canonicalLang = localized || lang === 'en' ? lang : 'en';
  const canonicalPath = `/${canonicalLang}/${hub}/${slug}`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': hub === 'blog' ? 'Article' : 'TouristAttraction',
    name: title,
    description: typeof description === 'string' ? description.slice(0, 500) : '',
    url: `${SITE_URL}${canonicalPath}`,
  };
  return {
    title,
    description: typeof description === 'string' ? description : pack.description,
    h1: title,
    body: typeof body === 'string' ? body : description,
    bullets: bullets.map((b) => (typeof b === 'string' ? b : b.title)).filter(Boolean),
    localized,
    jsonLd,
  };
}

function buildWebPageJsonLd(lang, rest, title, description) {
  const path = rest ? `/${lang}/${rest}` : `/${lang}`;
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: title,
    description,
    url: `${SITE_URL}${path}`,
    isPartOf: {
      '@type': 'WebSite',
      name: 'Hai Sri Lanka Tours',
      url: SITE_URL,
    },
    inLanguage: lang === 'zh' ? 'zh-CN' : lang,
  };
}

function injectDocument(html, seo) {
  const canonicalPath =
    seo.canonicalPath || (seo.rest ? `/${seo.lang}/${seo.rest}` : `/${seo.lang}`);
  const canonical = `${SITE_URL}${canonicalPath}`;
  const robots = seo.noIndex ? 'noindex,follow' : 'index,follow';
  const emitCluster = seo.emitHreflang !== false && !seo.noIndex;

  const tags = [`<meta name="robots" content="${robots}">`];
  tags.unshift(`<link rel="canonical" href="${canonical}">`);
  tags.push(`<meta property="og:title" content="${escapeHtml(seo.title)}">`);
  tags.push(`<meta property="og:description" content="${escapeHtml(seo.description)}">`);
  tags.push(`<meta property="og:url" content="${canonical}">`);
  tags.push(`<meta property="og:type" content="website">`);
  tags.push(`<meta property="og:locale" content="${OG_LOCALE[seo.lang] || seo.lang}">`);
  tags.push(`<meta property="og:site_name" content="Hai Sri Lanka Tours">`);

  if (emitCluster) {
    const alternates = LOCALES.map((loc) => {
      const href = seo.rest ? `${SITE_URL}/${loc.code}/${seo.rest}` : `${SITE_URL}/${loc.code}`;
      return `<link rel="alternate" hreflang="${loc.hreflang}" href="${href}">`;
    }).join('');
    const xDefault = seo.rest ? `${SITE_URL}/en/${seo.rest}` : `${SITE_URL}/en`;
    tags.push(alternates);
    tags.push(`<link rel="alternate" hreflang="x-default" href="${xDefault}">`);
  }
  if (seo.jsonLd && !seo.noIndex) {
    tags.push(
      `<script type="application/ld+json">${JSON.stringify(seo.jsonLd).replace(/</g, '\\u003c')}</script>`,
    );
  }

  html = html.replace(/<html lang="[^"]*"/i, `<html lang="${seo.lang}"`);
  html = html.replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtml(seo.title)}</title>`);
  html = html.replace(
    /<meta\s+name="description"[^>]*>/i,
    `<meta name="description" content="${escapeHtml(seo.description)}">`,
  );
  html = html.replace(/href="\/en\/privacy"/g, `href="/${seo.lang}/privacy"`);

  html = html.replace(/<link[^>]+rel=["']canonical["'][^>]*>/gi, '');
  html = html.replace(/<meta[^>]+name=["']robots["'][^>]*>/gi, '');
  html = html.replace(/<script type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/gi, '');
  html = html.replace('</head>', `${tags.join('')}</head>`);

  // Always expose crawl text so Google can judge language uniqueness.
  const crawl = buildCrawlBlock(seo);
  if (html.includes('<app-root></app-root>')) {
    html = html.replace('<app-root></app-root>', `${crawl}<app-root></app-root>`);
  } else if (html.includes('<app-root>')) {
    html = html.replace('<app-root>', `${crawl}<app-root>`);
  } else {
    html = html.replace('</body>', `${crawl}</body>`);
  }

  return html;
}

function buildCrawlBlock(seo) {
  const bullets = (seo.bullets || [])
    .map((b) => `<li>${escapeHtml(String(b))}</li>`)
    .join('');
  const nav = CRAWL_NAV.map((item) => {
    const href = item.path ? `/${seo.lang}/${item.path}` : `/${seo.lang}`;
    const label = navLabel(seo.lang, item.labelKey);
    return `<li><a href="${href}">${escapeHtml(label)}</a></li>`;
  }).join('');
  const rawBody = String(seo.body || seo.description || '').trim().slice(0, 1200);
  const body = escapeHtml(rawBody).replace(/\n+/g, '</p><p>');

  return (
    `<main id="hsl-seo-crawl" data-hsl-seo-crawl="1">` +
    `<article>` +
    `<h1>${escapeHtml(seo.h1 || seo.title)}</h1>` +
    `<p>${body}</p>` +
    (bullets ? `<ul>${bullets}</ul>` : '') +
    `<nav aria-label="Site"><ul>${nav}</ul></nav>` +
    `</article>` +
    `</main>`
  );
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
