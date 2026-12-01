import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Invite, NewInvite } from '../../common/models/invite.model';

@Injectable({ providedIn: 'root' })
export class InviteService {
  readonly #http = inject(HttpClient);

  getInvites(): Observable<Invite[]> {
    return this.#http.get<Invite[]>('/api/admin/invites');
  }

  createInvite(): Observable<NewInvite> {
    return this.#http.post<NewInvite>('/api/admin/invites', null);
  }

  revokeInvite(code: string): Observable<void> {
    return this.#http.delete<void>(`/api/admin/invites/${code}`);
  }
}
