import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  Observable,
  catchError,
  combineLatest,
  forkJoin,
  map,
  of,
  shareReplay,
  switchMap,
} from 'rxjs';
import type {
  Tour,
  TourListPageContent,
  TourListsContent,
  TourManifest,
} from '../models/tour.model';
import { ContentLocalizeService } from './content-localize.service';
import { LocaleService } from './locale.service';

/** Result of loading one tour by slug — never conflate network errors with 404. */
export type TourLookup =
  | { kind: 'found'; tour: Tour }
  | { kind: 'missing' }
  | { kind: 'error' };

@Injectable({ providedIn: 'root' })
export class TourService {
  private readonly http = inject(HttpClient);
  private readonly localize = inject(ContentLocalizeService);
  private readonly locale = inject(LocaleService);
  private readonly lang$ = this.locale.lang$;

  private readonly manifest$ = this.http
    .get<TourManifest>('/assets/json/tours/manifest.json')
    .pipe(shareReplay(1));

  private readonly lists$ = this.http
    .get<TourListsContent>('/assets/json/tours/lists.json')
    .pipe(shareReplay(1));

  private readonly baseTours$ = this.manifest$.pipe(
    switchMap((manifest) => {
      const published = manifest.tours.filter((t) => t.status === 'published');
      if (!published.length) {
        return of([] as Tour[]);
      }
      return forkJoin(
        published.map((entry) =>
          this.http
            .get<Tour>(`/assets/json/tours/items/${entry.slug}.json`)
            .pipe(catchError(() => of(null))),
        ),
      ).pipe(map((items) => items.filter((t): t is Tour => Boolean(t && t.status === 'published'))));
    }),
    shareReplay(1),
  );

  getManifest(): Observable<TourManifest> {
    return this.manifest$;
  }

  getListContent(category: 'hub' | 'day' | 'multi-day'): Observable<TourListPageContent> {
    return combineLatest([this.lists$, this.lang$]).pipe(
      switchMap(([lists, lang]) =>
        this.localize.localizeEntity(lists, 'tours/lists.json', lang).pipe(
          map((localized) => localized[category]),
        ),
      ),
    );
  }

  getDayTours(): Observable<Tour[]> {
    return this.getAllTours().pipe(map((tours) => tours.filter((t) => t.category === 'day')));
  }

  getMultiDayTours(): Observable<Tour[]> {
    return this.getAllTours().pipe(map((tours) => tours.filter((t) => t.category === 'multi-day')));
  }

  getAllTours(): Observable<Tour[]> {
    return combineLatest([this.baseTours$, this.lang$]).pipe(
      switchMap(([tours, lang]) => {
        if (!tours.length) {
          return of([]);
        }
        return forkJoin(
          tours.map((tour) =>
            this.localize.localizeEntity(tour, `tours/items/${tour.slug}.json`, lang),
          ),
        );
      }),
    );
  }

  getBySlug(slug: string): Observable<Tour | undefined> {
    return this.lookupBySlug(slug).pipe(
      map((result) => (result.kind === 'found' ? result.tour : undefined)),
    );
  }

  /**
   * Load a published tour. Distinguishes missing (404/draft) from transport errors
   * so the detail page never paints noindex on a real URL after a flaky fetch.
   */
  lookupBySlug(slug: string): Observable<TourLookup> {
    return combineLatest([
      this.http.get<Tour>(`/assets/json/tours/items/${slug}.json`).pipe(
        map((tour): TourLookup =>
          tour.status === 'published' ? { kind: 'found', tour } : { kind: 'missing' },
        ),
        catchError((err: unknown): Observable<TourLookup> => {
          if (err instanceof HttpErrorResponse && err.status === 404) {
            return of({ kind: 'missing' });
          }
          return of({ kind: 'error' });
        }),
      ),
      this.lang$,
    ]).pipe(
      switchMap(([result, lang]) => {
        if (result.kind !== 'found') {
          return of(result);
        }
        return this.localize
          .localizeEntity(result.tour, `tours/items/${result.tour.slug}.json`, lang)
          .pipe(map((tour) => ({ kind: 'found' as const, tour })));
      }),
    );
  }

  getByLocalizedSlug(_locale: string, slug: string): Observable<Tour | undefined> {
    return this.lookupByLocalizedSlug(_locale, slug).pipe(
      map((result) => (result.kind === 'found' ? result.tour : undefined)),
    );
  }

  lookupByLocalizedSlug(_locale: string, slug: string): Observable<TourLookup> {
    return this.lookupBySlug(slug).pipe(
      switchMap((direct) => {
        if (direct.kind === 'found' || direct.kind === 'error') {
          return of(direct);
        }
        return this.getAllTours().pipe(
          map((tours): TourLookup => {
            const tour = tours.find(
              (t) =>
                t.slug === slug ||
                (t.localizedSlugs && Object.values(t.localizedSlugs).includes(slug)),
            );
            return tour ? { kind: 'found', tour } : { kind: 'missing' };
          }),
          catchError((): Observable<TourLookup> => of({ kind: 'error' })),
        );
      }),
    );
  }

  getFeatured(): Observable<Tour[]> {
    return this.getFeaturedTours(undefined, 50);
  }

  /**
   * Homepage-safe featured loader: reads compact manifest flags, then fetches
   * only the needed item JSON files (avoids N+1 critical-path chain).
   */
  getFeaturedTours(
    category?: 'day' | 'multi-day',
    limit = 3,
  ): Observable<Tour[]> {
    return this.manifest$.pipe(
      map((manifest) =>
        manifest.tours
          .filter(
            (t) =>
              t.status === 'published' &&
              (!category || t.category === category) &&
              (t.featured || t.bestSeller),
          )
          .slice(0, limit)
          .map((t) => t.slug),
      ),
      switchMap((slugs) => this.getBySlugs(slugs)),
    );
  }

  getBySlugs(slugs: string[]): Observable<Tour[]> {
    if (!slugs.length) {
      return of([]);
    }
    const unique = [...new Set(slugs)];
    return combineLatest([
      forkJoin(
        unique.map((slug) =>
          this.http.get<Tour>(`/assets/json/tours/items/${slug}.json`).pipe(
            map((tour) => (tour.status === 'published' ? tour : null)),
            catchError(() => of(null)),
          ),
        ),
      ),
      this.lang$,
    ]).pipe(
      switchMap(([items, lang]) => {
        const published = items.filter((t): t is Tour => Boolean(t));
        if (!published.length) {
          return of([]);
        }
        return forkJoin(
          published.map((tour) =>
            this.localize.localizeEntity(tour, `tours/items/${tour.slug}.json`, lang),
          ),
        ).pipe(
          map((localized) => {
            const bySlug = new Map(localized.map((t) => [t.slug, t]));
            return slugs.map((slug) => bySlug.get(slug)).filter((t): t is Tour => Boolean(t));
          }),
        );
      }),
    );
  }
}
