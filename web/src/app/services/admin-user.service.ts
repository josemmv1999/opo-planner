import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AdminUser, PasswordResetLink } from '../../common/models/admin-user.model';

@Injectable({ providedIn: 'root' })
export class AdminUserService {
  readonly #http = inject(HttpClient);

  getUsers(): Observable<AdminUser[]> {
    return this.#http.get<AdminUser[]>('/api/admin/users');
  }

  createPasswordReset(userId: number): Observable<PasswordResetLink> {
    return this.#http.post<PasswordResetLink>(`/api/admin/users/${userId}/password-reset`, null);
  }
}
