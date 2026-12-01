import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { Button } from '../../../common/components/button/button';
import { CopyLink } from '../../../common/components/copy-link/copy-link';
import { AdminUser } from '../../../common/models/admin-user.model';
import { FormatDatePipe } from '../../../common/pipes/format-date.pipe';

@Component({
  selector: 'app-user-list',
  imports: [TranslatePipe, Button, CopyLink, FormatDatePipe],
  template: `
    <ul class="list-unstyled d-flex flex-column gap-2 mb-0">
      @for (user of users(); track user.id) {
        <li class="user-list__item d-flex flex-column gap-2">
          <div class="d-flex align-items-center gap-3">
            <div class="flex-grow-1 overflow-hidden">
              <p class="fw-bold text-break mb-0">
                {{ user.name }} {{ user.surname }}
                @if (user.isAdmin) {
                  <span class="badge rounded-pill text-bg-dark ms-1">
                    {{ 'admin.users.admin' | translate }}
                  </span>
                }
              </p>
              <p class="small text-body-secondary text-break mb-0">
                {{
                  'admin.users.meta'
                    | translate
                      : { email: user.email, date: user.createdAt | formatDate: 'd MMM yyyy' }
                }}
              </p>
            </div>
            <button
              app-button
              type="button"
              variant="outline-primary"
              icon="key"
              [isIconOnly]="true"
              [isLoading]="creatingUserId() === user.id"
              [disabled]="creatingUserId() !== null"
              [title]="'admin.users.createReset' | translate"
              [attr.aria-label]="'admin.users.createReset' | translate"
              (click)="resetRequested.emit(user.id)"></button>
          </div>
          @if (reset(); as reset) {
            @if (reset.userId === user.id) {
              <app-copy-link [link]="reset.link" [label]="'admin.users.resetLink' | translate" />
              <p class="small fw-bold mb-0">
                {{
                  'admin.users.resetExpires'
                    | translate: { time: reset.expiresAt | formatDate: 'HH:mm' }
                }}
              </p>
            }
          }
        </li>
      }
    </ul>
  `,
  styles: `
    .user-list__item {
      padding: 0.75rem 1rem;
      border: 0.125rem solid rgba(var(--bs-dark-rgb), 0.14);
      border-radius: var(--bs-border-radius);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserList {
  readonly users = input.required<AdminUser[]>();
  readonly creatingUserId = input.required<number | null>();
  readonly reset = input.required<{ userId: number; link: string; expiresAt: string } | null>();
  readonly resetRequested = output<number>();
}
