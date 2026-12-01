import { ChangeDetectionStrategy, Component, input, linkedSignal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { Button } from '../button/button';

@Component({
  selector: 'app-copy-link',
  imports: [Button, TranslatePipe],
  template: `
    <div class="d-flex gap-2">
      <input
        #field
        class="form-control"
        type="text"
        readonly
        [value]="link()"
        [attr.aria-label]="label()"
        (focus)="field.select()" />
      <button
        app-button
        type="button"
        variant="outline-primary"
        [icon]="isCopied() ? 'check' : 'copy'"
        [isIconOnly]="true"
        [title]="(isCopied() ? 'copyLink.copied' : 'copyLink.copy') | translate"
        [attr.aria-label]="(isCopied() ? 'copyLink.copied' : 'copyLink.copy') | translate"
        (click)="copy()"></button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CopyLink {
  readonly link = input.required<string>();
  readonly label = input.required<string>();

  protected readonly isCopied = linkedSignal({ source: this.link, computation: () => false });

  protected copy(): void {
    void navigator.clipboard?.writeText(this.link()).then(() => this.isCopied.set(true));
  }
}
