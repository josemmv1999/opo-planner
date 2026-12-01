import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { Button } from '../../../common/components/button/button';
import { Invite } from '../../../common/models/invite.model';
import { FormatDatePipe } from '../../../common/pipes/format-date.pipe';

@Component({
  selector: 'app-invite-list',
  imports: [TranslatePipe, Button, FormatDatePipe],
  template: `
    <ul class="list-unstyled d-flex flex-column gap-2 mb-0">
      @for (invite of invites(); track invite.code) {
        <li class="invite-list__item d-flex align-items-center gap-3">
          <div class="flex-grow-1 overflow-hidden">
            <span
              class="badge rounded-pill"
              [class.text-bg-primary]="invite.status === 'pending'"
              [class.text-bg-success]="invite.status === 'used'"
              [class.text-bg-secondary]="invite.status === 'expired'">
              {{ 'admin.invites.status.' + invite.status | translate }}
            </span>
            <p class="small text-body-secondary text-break mt-1 mb-0">
              {{
                'admin.invites.meta'
                  | translate
                    : {
                        date: invite.expiresAt | formatDate: 'd MMM yyyy, HH:mm',
                        email: invite.createdBy,
                      }
              }}
            </p>
            @if (invite.status === 'used') {
              <p class="small fw-bold text-break mb-0">
                {{
                  invite.usedBy
                    ? ('admin.invites.usedBy' | translate: { email: invite.usedBy })
                    : ('admin.invites.usedByDeleted' | translate)
                }}
              </p>
            }
          </div>
          @if (invite.status === 'pending') {
            <button
              app-button
              type="button"
              variant="outline-danger"
              icon="delete"
              [isIconOnly]="true"
              [isLoading]="revokingCode() === invite.code"
              [disabled]="revokingCode() !== null"
              [title]="'admin.invites.revoke' | translate"
              [attr.aria-label]="'admin.invites.revoke' | translate"
              (click)="revoked.emit(invite.code)"></button>
          }
        </li>
      }
    </ul>
  `,
  styles: `
    .invite-list__item {
      padding: 0.75rem 1rem;
      border: 0.125rem solid rgba(var(--bs-dark-rgb), 0.14);
      border-radius: var(--bs-border-radius);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InviteList {
  readonly invites = input.required<Invite[]>();
  readonly revokingCode = input.required<string | null>();
  readonly revoked = output<string>();
}
