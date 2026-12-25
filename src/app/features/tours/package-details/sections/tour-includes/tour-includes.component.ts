import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RevealDirective } from '../../../../../core/directives/reveal.directive';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  selector: 'app-tour-includes',
  standalone: true,
  imports: [TranslocoPipe, RevealDirective],
  templateUrl: './tour-includes.component.html',
  styleUrl: './tour-includes.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TourIncludesComponent {
  readonly includes = input.required<string[]>();
  readonly excludes = input.required<string[]>();
}
