import { createHash, randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

const RESET_HOURS = 1;

export const hashResetToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

export const createPasswordReset = (
  database: DatabaseSync,
  userId: number,
  createdBy: number | null,
): { token: string; expiresAt: string } => {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + RESET_HOURS * 60 * 60 * 1000).toISOString();
  database.prepare('DELETE FROM password_resets WHERE user_id = ? AND used_at IS NULL').run(userId);
  database
    .prepare(
      `INSERT INTO password_resets (token_hash, user_id, created_by, expires_at)
        VALUES (?, ?, ?, ?)`,
    )
    .run(hashResetToken(token), userId, createdBy, expiresAt);
  return { token, expiresAt };
};

export const createResetPath = (database: DatabaseSync, email: string): string | null => {
  const user = database.prepare('SELECT id FROM users WHERE email = ?').get(email) as
    { id: number } | undefined;
  return user ? `/reset-password?token=${createPasswordReset(database, user.id, null).token}` : null;
};
