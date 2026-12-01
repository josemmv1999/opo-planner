export interface NewInvite {
  code: string;
  expiresAt: string;
}

export interface Invite extends NewInvite {
  status: 'pending' | 'used' | 'expired';
  createdBy: string;
  usedBy: string | null;
  usedAt: string | null;
}
