import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

/** Middleware injects #hsl-seo-crawl for Googlebot; remove after Angular owns the page. */
function removeSeoCrawlShell(): void {
  document.querySelectorAll('[data-hsl-seo-crawl="1"]').forEach((node) => node.remove());
}

/** Separated so main.ts can yield a frame before evaluating app code. */
export function bootstrap() {
  return bootstrapApplication(App, appConfig).then((appRef) => {
    removeSeoCrawlShell();
    return appRef;
  });
}
