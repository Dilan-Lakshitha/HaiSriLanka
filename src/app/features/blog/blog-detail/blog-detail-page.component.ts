import { AsyncPipe, DatePipe, NgOptimizedImage } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map, of, switchMap, tap } from 'rxjs';
import { RevealDirective } from '../../../core/directives/reveal.directive';
import type { BlogPost } from '../../../core/models';
import { BreadcrumbService } from '../../../core/services/breadcrumb.service';
import { BlogService } from '../../../core/services/content.services';
import { LocaleService } from '../../../core/services/locale.service';
import { TourService } from '../../../core/services/tour.service';
import {
  buildArticleSchema,
  buildBreadcrumbSchema,
  buildGraph,
} from '../../../core/seo/schema/schema.builders';
import { SeoService } from '../../../core/seo/seo.service';
import { canonicalPathFor, isLocalizedText } from '../../../core/seo/locale-quality';
import { goToNotFound } from '../../../core/seo/soft-404';
import { APP_CONFIG } from '../../../core/config/app.config';
import { BreadcrumbComponent } from '../../../shared/components/breadcrumb/breadcrumb.component';
import { UiButtonComponent } from '../../../shared/ui/button/ui-button.component';
import { UiContainerComponent } from '../../../shared/ui/container/ui-container.component';
import { TourRelatedComponent } from '../../tours/package-details/sections/tour-related/tour-related.component';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  selector: 'app-blog-detail-page',
  standalone: true,
  imports: [
    TranslocoPipe,
    AsyncPipe,
    DatePipe,
    NgOptimizedImage,
    RouterLink,
    RevealDirective,
    BreadcrumbComponent,
    UiButtonComponent,
    UiContainerComponent,
    TourRelatedComponent,
  ],
  templateUrl: './blog-detail-page.component.html',
  styleUrl: './blog-detail-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BlogDetailPageComponent {
  private readonly blogs = inject(BlogService);
  private readonly tours = inject(TourService);
  private readonly seo = inject(SeoService);
  private readonly breadcrumbs = inject(BreadcrumbService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly locale = inject(LocaleService);

  readonly vm$ = this.route.paramMap.pipe(
    switchMap((params) => {
      const slug = params.get('slug') || '';
      return this.blogs.getBySlug(slug).pipe(
        switchMap((post) => {
          if (!post) {
            return of({
              post: null as BlogPost | null,
              paragraphs: [] as string[],
              related: [],
              lang: this.locale.activeLang(),
              slug,
            });
          }
          const paragraphs = post.content
            .split(/\n\s*\n/)
            .map((p) => p.trim())
            .filter(Boolean);
          return this.tours.getBySlugs(post.relatedTourSlugs || []).pipe(
            map((related) => ({
              post,
              paragraphs,
              related,
              lang: this.locale.activeLang(),
              slug,
            })),
          );
        }),
      );
    }),
    tap((vm) => {
      if (vm.post) {
        this.applySeo(vm.post, vm.lang);
        this.breadcrumbs.set([
          { label: 'Home', url: `/${vm.lang}` },
          { label: 'Journal', url: `/${vm.lang}/blog` },
          { label: vm.post.title },
        ]);
      } else {
        goToNotFound(this.router, vm.lang);
      }
    }),
  );

  private applySeo(post: BlogPost, lang: string): void {
    const path = `blog/${post.slug}`;
    const localized = isLocalizedText(lang, post.content || post.excerpt || post.title);
    const canonicalPath = canonicalPathFor(lang, path, localized);
    this.seo.update({
      title: post.seo.metaTitle,
      description: post.seo.metaDescription,
      keywords: post.seo.keywords,
      path,
      canonicalUrl: `${APP_CONFIG.siteUrl}${canonicalPath}`,
      noIndex: !localized && lang !== 'en',
      emitHreflang: localized || lang === 'en',
      image: post.images[0]?.src,
      type: 'article',
      jsonLd: buildGraph(
        buildBreadcrumbSchema([
          { name: 'Home', url: `/${lang}` },
          { name: 'Journal', url: `/${lang}/blog` },
          { name: post.title, url: `/${lang}/${path}` },
        ]),
        buildArticleSchema(post, lang),
      ),
    });
  }
}
