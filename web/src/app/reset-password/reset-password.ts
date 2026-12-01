import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { SessionService } from '../../common/services/session.service';
import { ResetPasswordForm } from './reset-password-form/reset-password-form';
import { ResetPasswordStore } from './reset-password.store';

@Component({
  selector: 'app-reset-password',
  imports: [ResetPasswordForm, RouterLink, TranslatePipe],
  providers: [ResetPasswordStore],
  template: `
    <h1 class="h3 card-title">{{ 'resetPassword.title' | translate }}</h1>
    @if (store.hasReset()) {
      <p role="status">{{ 'resetPassword.success' | translate }}</p>
    } @else if (!token() || store.error() === 'invalidLink') {
      <p class="text-danger" role="alert">{{ 'resetPassword.invalidLink' | translate }}</p>
    } @else {
      <app-reset-password-form
        [isSaving]="store.isResetting()"
        [hasError]="store.error() === 'resetting'"
        (submitted)="store.resetPassword({ token: token() ?? '', password: $event })" />
    }
    <p class="text-center mt-3 mb-0">
      <a routerLink="/login">{{ 'resetPassword.goToLogin' | translate }}</a>
    </p>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResetPassword {
  readonly #session = inject(SessionService);

  protected readonly store = inject(ResetPasswordStore);

  readonly token = input<string>();

  constructor() {
    // Every session is closed by now, so this browser has to log in again.
    effect(() => this.store.hasReset() && this.#session.end());
  }
}
