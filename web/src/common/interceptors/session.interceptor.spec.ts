import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionService } from '../services/session.service';
import { sessionInterceptor } from './session.interceptor';

describe('sessionInterceptor', () => {
  const end = vi.fn();
  const navigate = vi.fn();

  const fail = (url: string, status: number): void => {
    const onError = vi.fn();
    TestBed.inject(HttpClient).get(url).subscribe({ error: onError });
    TestBed.inject(HttpTestingController).expectOne(url).flush(null, { status, statusText: '' });
    expect(onError).toHaveBeenCalled();
  };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([sessionInterceptor])),
        provideHttpClientTesting(),
        { provide: SessionService, useValue: { end } },
        { provide: Router, useValue: { navigate } },
      ],
    });
  });

  it('ends the session and goes to login on a 401', () => {
    fail('/api/auth/me', 401);
    expect(end).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });

  it('ignores a failed login and other errors', () => {
    fail('/api/auth/login', 401);
    fail('/api/home', 500);
    expect(end).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });
});
