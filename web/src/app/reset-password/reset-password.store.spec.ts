import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountService } from '../services/account.service';
import { ResetPasswordStore } from './reset-password.store';

describe('ResetPasswordStore', () => {
  let store: InstanceType<typeof ResetPasswordStore>;
  const resetPassword = vi.fn(() => of(undefined));
  const change = { token: 'token', password: 'Newpass123' };
  const failWith = (status: number) =>
    resetPassword.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status })));

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [ResetPasswordStore, { provide: AccountService, useValue: { resetPassword } }],
    });
    store = TestBed.inject(ResetPasswordStore);
  });

  it('flags a changed password', () => {
    store.resetPassword(change);
    expect(resetPassword).toHaveBeenCalledWith('token', 'Newpass123');
    expect(store.hasReset()).toBe(true);
  });

  it('tells an invalid link apart from other errors', () => {
    failWith(403);
    store.resetPassword(change);
    expect(store.error()).toBe('invalidLink');
    failWith(500);
    store.resetPassword(change);
    expect(store.error()).toBe('resetting');
    expect(store.hasReset()).toBe(false);
  });
});
