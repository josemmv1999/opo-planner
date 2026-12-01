export interface AdminUser {
  id: number;
  name: string;
  surname: string;
  email: string;
  isAdmin: boolean;
  createdAt: string;
}

export interface PasswordResetLink {
  token: string;
  expiresAt: string;
}
