import { randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { Router, type Response } from 'express';
import { hashPassword, verifyPassword } from '../password.ts';
import { isFilled, isStrongPassword } from '../validation.ts';
import { AUTH_LIMIT, createAuthLimiter } from './auth-limiter.ts';
import { hashResetToken } from './password-reset.ts';
import {
  requireUser,
  SESSION_COOKIE,
  sessionCookieOptions,
  type AuthenticatedResponse,
} from './require-user.ts';
import { toUser, type UserRow } from './user.ts';

export const authRoutes = (database: DatabaseSync, authLimit = AUTH_LIMIT): Router => {
  const findUser = database.prepare('SELECT * FROM users WHERE email = ?');
  const insertUser = database.prepare(
    'INSERT INTO users (name, surname, email, password_hash) VALUES (?, ?, ?, ?) RETURNING *',
  );
  const insertSession = database.prepare(
    'INSERT INTO sessions (token, user_id, last_used_at) VALUES (?, ?, CURRENT_TIMESTAMP)',
  );
  const deleteSession = database.prepare('DELETE FROM sessions WHERE token = ?');
  const findAnyUser = database.prepare('SELECT 1 FROM users LIMIT 1');
  const findInvite = database.prepare(
    'SELECT 1 FROM invites WHERE code = ? AND used_at IS NULL AND expires_at > ?',
  );
  const useInvite = database.prepare(
    `UPDATE invites SET used_by = ?, used_at = ?
      WHERE code = ? AND used_at IS NULL AND expires_at > ?`,
  );

  const findReset = database.prepare(
    `SELECT user_id FROM password_resets
      WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?`,
  );
  const useReset = database.prepare(
    'UPDATE password_resets SET used_at = ? WHERE token_hash = ?',
  );
  const updatePassword = database.prepare('UPDATE users SET password_hash = ? WHERE id = ?');
  const deleteUserSessions = database.prepare('DELETE FROM sessions WHERE user_id = ?');

  const findPendingReset = (tokenHash: string) =>
    findReset.get(tokenHash, new Date().toISOString()) as { user_id: number } | undefined;

  const resetPassword = (tokenHash: string, passwordHash: string): boolean => {
    database.exec('BEGIN');
    try {
      const reset = findPendingReset(tokenHash);
      if (reset) {
        updatePassword.run(passwordHash, reset.user_id);
        useReset.run(new Date().toISOString(), tokenHash);
        deleteUserSessions.run(reset.user_id);
      }
      database.exec('COMMIT');
      return !!reset;
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
  };

  // The first user of an empty database registers without an invite.
  const canRegister = (code: string): boolean =>
    !findAnyUser.get() || !!findInvite.get(code, new Date().toISOString());

  const createInvitedUser = (code: string, values: string[]): UserRow | null => {
    database.exec('BEGIN');
    try {
      const needsInvite = !!findAnyUser.get();
      const user = insertUser.get(...values) as unknown as UserRow;
      const now = new Date().toISOString();
      const isAllowed = !needsInvite || useInvite.run(user.id, now, code, now).changes > 0;
      database.exec(isAllowed ? 'COMMIT' : 'ROLLBACK');
      return isAllowed ? user : null;
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
  };

  const startSession = (res: Response, user: UserRow): void => {
    const token = randomBytes(32).toString('hex');
    insertSession.run(token, user.id);
    res.cookie(SESSION_COOKIE, token, sessionCookieOptions());
  };

  return Router()
    .post('/register', createAuthLimiter(authLimit), async (req, res) => {
      const { name, surname, email, password, inviteCode } = req.body ?? {};
      if (!isFilled(name, surname, email, password) || !isStrongPassword(password))
        return void res.sendStatus(400);
      const code = typeof inviteCode === 'string' ? inviteCode : '';
      if (!canRegister(code)) return void res.sendStatus(403);
      if (findUser.get(email)) return void res.sendStatus(409);
      const passwordHash = await hashPassword(password);
      if (findUser.get(email)) return void res.sendStatus(409);
      const user = createInvitedUser(code, [name, surname, email, passwordHash]);
      if (!user) return void res.sendStatus(403);
      startSession(res, user);
      res.status(201).json(toUser(user));
    })
    .post('/login', createAuthLimiter(authLimit), async (req, res) => {
      const { email, password } = req.body ?? {};
      if (!isFilled(email, password)) return void res.sendStatus(400);
      const user = findUser.get(email) as UserRow | undefined;
      if (!user || !(await verifyPassword(password, user.password_hash)))
        return void res.sendStatus(401);
      startSession(res, user);
      res.json(toUser(user));
    })
    .post('/reset-password', createAuthLimiter(authLimit), async (req, res) => {
      const { token, password } = req.body ?? {};
      if (!isFilled(token, password) || !isStrongPassword(password))
        return void res.sendStatus(400);
      const tokenHash = hashResetToken(token);
      if (!findPendingReset(tokenHash)) return void res.sendStatus(403);
      const isReset = resetPassword(tokenHash, await hashPassword(password));
      res.sendStatus(isReset ? 204 : 403);
    })
    .get('/me', requireUser(database), (_req, res: AuthenticatedResponse) => {
      res.json(toUser(res.locals.user));
    })
    .post('/logout', requireUser(database), (_req, res: AuthenticatedResponse) => {
      deleteSession.run(res.locals.token);
      res.clearCookie(SESSION_COOKIE, sessionCookieOptions()).sendStatus(204);
    });
};
