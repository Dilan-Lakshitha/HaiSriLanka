import { Injectable, inject, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { APP_CONFIG } from '../config/app.config';
import { LocaleService } from '../services/locale.service';
import seoIndexFile from '../../../assets/json/seo-index.json';

/**
 * Built by scripts/build-seo-index.mjs. Same file the Vercel middleware and the
 * sitemaps use, so the tags Google sees after rendering JS always match the first HTML.
 * pages[path] = locales whose version of that page is indexable.
 */
const SEO_INDEX_PAGES: Readonly<Record<string, readonly string[]>> = (
  seoIndexFile as { pages: Record<string, string[]> }
).pages;

export interface SeoInput {
  title: string;
  description: string;
  keywords?: string[];
  path?: string;
  /** Absolute or path-only override. Use when locale content is an English stub → EN URL. */
  canonicalUrl?: string;
  image?: string;
  type?: 'website' | 'article' | 'product';
  noIndex?: boolean;
  /** When false, skip hreflang cluster (untranslated locale shells). Default true. */
  emitHreflang?: boolean;
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>> | null;
}

const DEFAULT_OG_IMAGE = '/assets/images/hero/carousel-nine-arch-ella.webp';

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);
  private readonly locale = inject(LocaleService);

  private readonly jsonLdNodes = signal<HTMLScriptElement[]>([]);

  update(input: SeoInput): void {
    const lang = this.locale.activeLang();
    const path = (input.path ?? '').split(/[?#]/)[0].replace(/^\/+|\/+$/g, '');
    const canonicalPath = path ? `/${lang}/${path}` : `/${lang}`;
    let canonicalUrl = input.canonicalUrl
      ? input.canonicalUrl.startsWith('http')
        ? input.canonicalUrl
        : `${APP_CONFIG.siteUrl}${input.canonicalUrl.startsWith('/') ? input.canonicalUrl : `/${input.canonicalUrl}`}`
      : `${APP_CONFIG.siteUrl}${canonicalPath}`;
    let noIndex = input.noIndex === true;
    let hreflangLocales: readonly string[] | null = null;

    // Public pages: seo-index.json is authoritative (never a per-page heuristic),
    // so robots/canonical/hreflang match the middleware's first HTML and the sitemap.
    const siblings = Object.prototype.hasOwnProperty.call(SEO_INDEX_PAGES, path)
      ? SEO_INDEX_PAGES[path]
      : undefined;
    if (siblings) {
      const indexable = siblings.includes(lang);
      noIndex = !indexable;
      canonicalUrl = indexable
        ? `${APP_CONFIG.siteUrl}${canonicalPath}`
        : `${APP_CONFIG.siteUrl}${path ? `/en/${path}` : '/en'}`;
      hreflangLocales = indexable ? siblings : [];
    }

    const image = this.resolveImage(input.image);
    const emitHreflang =
      input.emitHreflang !== false && !noIndex && (hreflangLocales === null || hreflangLocales.length > 0);

    this.title.setTitle(input.title);
    this.meta.updateTag({ name: 'description', content: input.description });

    if (input.keywords?.length) {
      this.meta.updateTag({ name: 'keywords', content: input.keywords.join(', ') });
    } else {
      this.meta.removeTag("name='keywords'");
    }

    // Default is index,follow. Untranslated locale shells use noindex + EN canonical.
    const robots = noIndex ? 'noindex,follow' : 'index,follow';
    this.meta.updateTag({
      name: 'robots',
      content: robots,
    });

    this.setLink('canonical', canonicalUrl);
    if (emitHreflang) {
      this.setHreflang(path, hreflangLocales);
    } else {
      this.document.head
        .querySelectorAll('link[rel="alternate"][hreflang]')
        .forEach((n: Element) => n.remove());
    }

    this.meta.updateTag({ property: 'og:title', content: input.title });
    this.meta.updateTag({ property: 'og:description', content: input.description });
    this.meta.updateTag({ property: 'og:url', content: canonicalUrl });
    this.meta.updateTag({ property: 'og:type', content: input.type ?? 'website' });
    this.meta.updateTag({ property: 'og:image', content: image });
    this.meta.updateTag({ property: 'og:locale', content: this.toOgLocale(lang) });
    this.meta.updateTag({ property: 'og:site_name', content: APP_CONFIG.siteName });

    this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
    this.meta.updateTag({ name: 'twitter:title', content: input.title });
    this.meta.updateTag({ name: 'twitter:description', content: input.description });
    this.meta.updateTag({ name: 'twitter:image', content: image });

    // Always reset JSON-LD so soft-404 / stub pages never keep previous schema.
    if (input.jsonLd) {
      this.setJsonLd(input.jsonLd);
    } else {
      this.clearJsonLd();
    }
  }

  private resolveImage(image?: string): string {
    const src = image || DEFAULT_OG_IMAGE;
    if (src.startsWith('http')) {
      return src;
    }
    return `${APP_CONFIG.siteUrl}${src.startsWith('/') ? src : `/${src}`}`;
  }

  private toOgLocale(lang: string): string {
    const map: Record<string, string> = {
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
    return map[lang] || `${lang}_${lang.toUpperCase()}`;
  }

  private setLink(rel: string, href: string, hreflang?: string): void {
    const selector = hreflang
      ? `link[rel="${rel}"][hreflang="${hreflang}"]`
      : `link[rel="${rel}"]:not([hreflang])`;
    let el = this.document.head.querySelector(selector) as HTMLLinkElement | null;
    if (!el) {
      el = this.document.createElement('link');
      el.setAttribute('rel', rel);
      if (hreflang) {
        el.setAttribute('hreflang', hreflang);
      }
      this.document.head.appendChild(el);
    }
    el.setAttribute('href', href);
  }

  private removeLink(rel: string): void {
    this.document.head
      .querySelectorAll(`link[rel="${rel}"]:not([hreflang])`)
      .forEach((n: Element) => n.remove());
  }

  private setHreflang(path: string, only: readonly string[] | null = null): void {
    this.document.head
      .querySelectorAll('link[rel="alternate"][hreflang]')
      .forEach((n: Element) => n.remove());

    const enabled = this.locale
      .enabledLocales()
      .filter((l) => only === null || only.includes(l.code));
    const locales =
      enabled.length > 0
        ? enabled
        : APP_CONFIG.supportedLocales.map((code) => ({
            code,
            hreflang: code,
            enabled: true,
            name: code,
            nativeName: code,
            dir: 'ltr' as const,
            flagCode: code === 'en' ? 'gb' : code === 'sv' ? 'se' : code === 'ja' ? 'jp' : code === 'zh' ? 'cn' : code,
          }));

    for (const loc of locales) {
      const hrefPath = path ? `/${loc.code}/${path}` : `/${loc.code}`;
      this.setLink('alternate', `${APP_CONFIG.siteUrl}${hrefPath}`, loc.hreflang);
    }
    const defaultPath = path
      ? `/${APP_CONFIG.defaultLocale}/${path}`
      : `/${APP_CONFIG.defaultLocale}`;
    this.setLink('alternate', `${APP_CONFIG.siteUrl}${defaultPath}`, 'x-default');
  }

  setJsonLd(data: Record<string, unknown> | Array<Record<string, unknown>>): void {
    this.clearJsonLd();
    const script = this.document.createElement('script');
    script.type = 'application/ld+json';
    script.text = JSON.stringify(data);
    script.setAttribute('data-seo-jsonld', 'true');
    this.document.head.appendChild(script);
    this.jsonLdNodes.set([script]);
  }

  clearJsonLd(): void {
    this.document.head
      .querySelectorAll('script[data-seo-jsonld="true"]')
      .forEach((n: Element) => n.remove());
    this.jsonLdNodes.set([]);
  }
}
