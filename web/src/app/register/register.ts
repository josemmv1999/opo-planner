import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { RegisterData } from '../../common/models/register-data.model';
import { RegisterForm } from './register-form/register-form';
import { RegisterStore } from './register.store';

@Component({
  selector: 'app-register',
  imports: [RegisterForm, RouterLink, TranslatePipe],
  providers: [RegisterStore],
  template: `
    @if (invite(); as inviteCode) {
      <app-register-form
        [isRegistering]="store.isRegistering()"
        (submitted)="register($event, inviteCode)"
        [error]="store.error()" />
    } @else {
      <h1 class="h3 card-title">{{ 'register.title' | translate }}</h1>
      <p>{{ 'register.inviteOnly' | translate }}</p>
      <p class="text-center mb-0">
        {{ 'register.hasAccount' | translate }}
        <a routerLink="/login">{{ 'register.goToLogin' | translate }}</a>
      </p>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Register {
  readonly #router = inject(Router);

  protected readonly store = inject(RegisterStore);

  readonly invite = input<string>();

  constructor() {
    effect(() => this.store.hasRegistered() && this.#router.navigate(['/login']));
  }

  protected register(data: Omit<RegisterData, 'inviteCode'>, inviteCode: string): void {
    this.store.register({ ...data, inviteCode });
  }
}
