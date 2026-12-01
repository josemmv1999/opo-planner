import { ChangeDetectionStrategy, Component, effect, inject, input, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { Button } from '../../../common/components/button/button';
import { PasswordInput } from '../../../common/components/password-input/password-input';
import { passwordValidator } from '../../../common/utils/password.validator';
import { validationErrorKey } from '../../../common/utils/validation-error-key';

const repeatedPasswordValidator = ({ value, parent }: AbstractControl): ValidationErrors | null =>
  !value || value === parent?.get('password')?.value ? null : { passwordMismatch: true };

@Component({
  selector: 'app-reset-password-form',
  imports: [ReactiveFormsModule, TranslatePipe, Button, PasswordInput],
  template: `
    <form class="d-flex flex-column gap-3" [formGroup]="form" (ngSubmit)="submit()">
      <app-password-input
        [control]="form.controls.password"
        autocomplete="new-password"
        [label]="'resetPassword.password' | translate"
        [error]="errorKey(form.controls.password) | translate" />
      <app-password-input
        [control]="form.controls.repeatedPassword"
        autocomplete="new-password"
        [label]="'resetPassword.repeatedPassword' | translate"
        [error]="errorKey(form.controls.repeatedPassword) | translate" />
      @if (hasError()) {
        <p class="text-danger small fw-bold mb-0" role="alert">
          {{ 'resetPassword.error' | translate }}
        </p>
      }
      <button
        app-button
        type="submit"
        class="w-100"
        [isLoading]="isSaving()"
        [disabled]="isSaving()">
        {{ 'resetPassword.submit' | translate }}
      </button>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResetPasswordForm {
  readonly #fb = inject(NonNullableFormBuilder);

  readonly isSaving = input.required<boolean>();
  readonly hasError = input.required<boolean>();
  readonly submitted = output<string>();

  protected readonly errorKey = validationErrorKey;
  protected readonly form = this.#fb.group({
    password: ['', [Validators.required, passwordValidator]],
    repeatedPassword: ['', [Validators.required, repeatedPasswordValidator]],
  });

  constructor() {
    this.form.controls.password.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.form.controls.repeatedPassword.updateValueAndValidity());
    effect(() => (this.isSaving() ? this.form.disable() : this.form.enable()));
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitted.emit(this.form.getRawValue().password);
  }
}
