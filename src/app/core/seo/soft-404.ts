import type { Router } from '@angular/router';

/**
 * Move Googlebot off a content URL onto a real HTTP 404 + noindex page.
 * Never call this for transient load failures — that would deindex real pages.
 */
export function goToNotFound(router: Router, lang: string): void {
  void router.navigate(['/', lang, 'not-found'], { replaceUrl: true });
}
