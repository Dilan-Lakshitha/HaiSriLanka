import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BreadcrumbService } from '../../../core/services/breadcrumb.service';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  selector: 'app-breadcrumb',
  standalone: true,
  imports: [TranslocoPipe, RouterLink],
  templateUrl: './breadcrumb.component.html',
  styleUrl: './breadcrumb.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BreadcrumbComponent {
  readonly breadcrumb = inject(BreadcrumbService);

  /** Some pages still pass English labels; map them to translated nav keys. */
  private static readonly LABEL_KEYS: Record<string, string> = {
    Home: 'nav.home',
    Tours: 'nav.tours',
    'Day Tours': 'nav.dayTours',
    'Multi-Day Tours': 'nav.multiDayTours',
    Destinations: 'nav.destinations',
    Experiences: 'nav.experiences',
    Journal: 'nav.blog',
    Reviews: 'nav.reviews',
  };

  labelKey(label: string): string | null {
    return BreadcrumbComponent.LABEL_KEYS[label] ?? null;
  }
}
