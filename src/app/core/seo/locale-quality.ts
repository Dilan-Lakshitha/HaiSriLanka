/**
 * Mirrors seo-indexability.js#isLocalizedText.
 * Untranslated locale pages must canonical to EN (or noindex) or Google will
 * report "Duplicate, Google chose different canonical than user".
 */
function normalizeText(value: string): string {
  return String(value || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .trim();
}

export function isLocalizedText(lang: string, text: string, enText = ''): boolean {
  if (!lang || lang === 'en') {
    return true;
  }
  const local = String(text || '').trim();
  const english = String(enText || '').trim();
  // CJK: a short sentence is already a full translation (keep in sync with seo-indexability.js).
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

/** Canonical path for a page: self when localized, otherwise English equivalent. */
export function canonicalPathFor(lang: string, path: string, localized: boolean): string {
  const clean = (path || '').replace(/^\//, '');
  const useLang = localized ? lang : 'en';
  return clean ? `/${useLang}/${clean}` : `/${useLang}`;
}
