import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { tapResponse } from '@ngrx/operators';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { pipe, switchMap, tap } from 'rxjs';
import { AccountService } from '../services/account.service';

interface ResetPasswordState {
  isResetting: boolean;
  hasReset: boolean;
  error: 'resetting' | 'invalidLink' | null;
}

export const ResetPasswordStore = signalStore(
  withState<ResetPasswordState>({
    isResetting: false,
    hasReset: false,
    error: null,
  }),
  withMethods((store, accountService = inject(AccountService)) => ({
    resetPassword: rxMethod<{ token: string; password: string }>(
      pipe(
        tap(() => patchState(store, { isResetting: true, error: null })),
        switchMap(({ token, password }) =>
          accountService.resetPassword(token, password).pipe(
            tapResponse({
              next: () => patchState(store, { isResetting: false, hasReset: true }),
              error: ({ status }: HttpErrorResponse) =>
                patchState(store, {
                  isResetting: false,
                  error: status === 403 ? 'invalidLink' : 'resetting',
                }),
            }),
          ),
        ),
      ),
    ),
  })),
);
