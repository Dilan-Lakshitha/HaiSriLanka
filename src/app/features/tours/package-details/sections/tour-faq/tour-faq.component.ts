import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { FaqItem } from '../../../../../core/models';
import { RevealDirective } from '../../../../../core/directives/reveal.directive';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  selector: 'app-tour-faq',
  standalone: true,
  imports: [TranslocoPipe, RevealDirective],
  templateUrl: './tour-faq.component.html',
  styleUrl: './tour-faq.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TourFaqComponent {
  readonly items = input.required<FaqItem[]>();
}
