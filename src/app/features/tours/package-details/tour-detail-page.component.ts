import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { combineLatest, map, of, switchMap, tap } from 'rxjs';
import { TourService } from '../../../core/services/tour.service';
import { ReviewService, CompanyService } from '../../../core/services/content.services';
import { LocaleService } from '../../../core/services/locale.service';
import { SeoService } from '../../../core/seo/seo.service';
import { goToNotFound } from '../../../core/seo/soft-404';
import { canonicalPathFor, isLocalizedText } from '../../../core/seo/locale-quality';
import { APP_CONFIG } from '../../../core/config/app.config';
import {
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildGraph,
  buildOrganizationSchema,
  buildTourOfferSchema,
  buildTourProductSchema,
  buildReviewSchema,
  tourProductRef,
} from '../../../core/seo/schema/schema.builders';
import { UiContainerComponent } from '../../../shared/ui/container/ui-container.component';
import { LightboxComponent } from '../../../shared/lightbox/lightbox.component';
import { TourHeroComponent } from './sections/tour-hero/tour-hero.component';
import { TourOverviewComponent } from './sections/tour-overview/tour-overview.component';
import { TourHighlightsComponent } from './sections/tour-highlights/tour-highlights.component';
import { TourItineraryComponent } from './sections/tour-itinerary/tour-itinerary.component';
import { TourIncludesComponent } from './sections/tour-includes/tour-includes.component';
import { TourGalleryPreviewComponent } from './sections/tour-gallery-preview/tour-gallery-preview.component';
import { TourFaqComponent } from './sections/tour-faq/tour-faq.component';
import { TourRelatedComponent } from './sections/tour-related/tour-related.component';
import { TourBookingComponent } from './sections/tour-booking/tour-booking.component';
import { TourMobileBookBarComponent } from './sections/tour-mobile-book-bar/tour-mobile-book-bar.component';
import type { ImageAsset, Tour } from '../../../core/models';
import {
  tourExcluded,
  tourFaqs,
  tourGallery,
  tourIncluded,
  tourRelatedSlugs,
} from '../../../core/models/tour.model';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  selector: 'app-tour-detail-page',
  standalone: true,
  imports: [
    TranslocoPipe,
    AsyncPipe,
    UiContainerComponent,
    LightboxComponent,
    TourHeroComponent,
    TourOverviewComponent,
    TourHighlightsComponent,
    TourGalleryPreviewComponent,
    TourItineraryComponent,
    TourIncludesComponent,
    TourFaqComponent,
    TourRelatedComponent,
    TourBookingComponent,
    TourMobileBookBarComponent,
  ],
  templateUrl: './tour-detail-page.component.html',
  styleUrl: './tour-detail-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TourDetailPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly tours = inject(TourService);
  private readonly reviews = inject(ReviewService);
  private readonly company = inject(CompanyService);
  private readonly seo = inject(SeoService);
  readonly locale = inject(LocaleService);

  readonly galleryOpen = signal(false);
  readonly galleryStart = signal(0);

  readonly vm$ = this.route.paramMap.pipe(
    switchMap((params) => {
      const slug = params.get('slug') ?? '';
      return this.tours.lookupByLocalizedSlug(this.locale.activeLang(), slug).pipe(
        switchMap((lookup) => {
          if (lookup.kind === 'missing') {
            return of({ state: 'missing' as const });
          }
          if (lookup.kind === 'error') {
            return of({ state: 'error' as const });
          }
          const tour = lookup.tour;
          return combineLatest({
            tour: of(tour),
            reviews: this.reviews.getByTourSlug(tour.slug).pipe(
              map((external) => {
                const embedded = tour.reviews ?? [];
                const merged = [...embedded];
                for (const review of external) {
                  if (!merged.some((r) => r.id === review.id)) {
                    merged.push(review);
                  }
                }
                return merged;
              }),
            ),
            related: this.tours.getBySlugs(tourRelatedSlugs(tour)),
            company: this.company.getCompany(),
          }).pipe(map((data) => ({ state: 'ok' as const, ...data })));
        }),
      );
    }),
    map((data) => {
      if (data.state !== 'ok') {
        return data;
      }
      const detailPath = data.tour.category === 'day' ? 'day-tour' : 'multi-day-tour';
      const listPath = data.tour.category === 'day' ? 'day-tours' : 'multi-day-tours';
      const gallery: ImageAsset[] = tourGallery(data.tour);
      return {
        state: 'ok' as const,
        tour: data.tour,
        reviews: data.reviews,
        related: data.related,
        company: data.company,
        lang: this.locale.activeLang(),
        detailPath,
        listPath,
        gallery,
        galleryCount: gallery.length,
        included: tourIncluded(data.tour),
        excluded: tourExcluded(data.tour),
        faqs: tourFaqs(data.tour),
      };
    }),
    tap((vm) => {
      if (vm.state === 'ok') {
        this.applySeo(vm);
        return;
      }
      if (vm.state === 'missing') {
        // Leave content URL; move crawlers to HTTP 404 + noindex (never poison this URL).
        goToNotFound(this.router, this.locale.activeLang());
        return;
      }
      // Transient fetch failure: keep middleware index,follow — do not set noindex.
      this.seo.update({
        title: 'Tour temporarily unavailable | Hai Sri Lanka Tours',
        description: 'This tour page could not be loaded. Please try again.',
        path: this.router.url.split('/').filter(Boolean).slice(1).join('/') || 'tour',
        noIndex: false,
        jsonLd: null,
      });
    }),
  );

  openGallery(index = 0): void {
    this.galleryStart.set(index);
    this.galleryOpen.set(true);
  }

  closeGallery(): void {
    this.galleryOpen.set(false);
  }

  private applySeo(vm: {
    tour: Tour;
    lang: string;
    detailPath: string;
    listPath: string;
    reviews: import('../../../core/models').Review[];
    company: import('../../../core/models').CompanyInfo;
    faqs: import('../../../core/models').FaqItem[];
  }): void {
    const { tour, lang, detailPath, listPath, reviews, company, faqs } = vm;
    const path = `${detailPath}/${tour.slug}`;
    const listLabel = tour.category === 'day' ? 'Day Tours' : 'Multi-Day Tours';
    const { url: productUrl, productId } = tourProductRef(tour, lang);
    const itemReviewed = {
      '@type': 'Product' as const,
      '@id': productId,
      name: tour.title,
      url: productUrl,
    };

    const localized = isLocalizedText(
      lang,
      tour.overview || tour.description || tour.metaDescription || tour.title,
    );
    const canonicalPath = canonicalPathFor(lang, path, localized);

    this.seo.update({
      title: tour.seoTitle || tour.seo.metaTitle,
      description: tour.metaDescription || tour.seo.metaDescription,
      keywords: tour.seo.keywords,
      path,
      canonicalUrl: `${APP_CONFIG.siteUrl}${canonicalPath}`,
      image: tour.heroImage?.src || tour.images[0]?.src,
      type: 'product',
      // Untranslated locale shells defer to EN; explicit tour.seo.noIndex still wins.
      noIndex: tour.seo.noIndex === true || (!localized && lang !== 'en'),
      emitHreflang: localized || lang === 'en',
      jsonLd: buildGraph(
        buildOrganizationSchema(company),
        buildTourProductSchema(tour, lang, reviews),
        buildTourOfferSchema(tour, lang),
        buildBreadcrumbSchema([
          { name: 'Home', url: `${APP_CONFIG.siteUrl}/${lang}` },
          { name: listLabel, url: `${APP_CONFIG.siteUrl}/${lang}/${listPath}` },
          { name: tour.title, url: `${APP_CONFIG.siteUrl}/${lang}/${path}` },
        ]),
        faqs.length ? buildFaqSchema(faqs) : null,
        // Standalone Review nodes with itemReviewed.name — required by GSC review snippets.
        ...reviews
          .slice(0, 5)
          .map((review) => buildReviewSchema(review, itemReviewed)),
      ),
    });
  }
}
