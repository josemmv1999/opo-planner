import { randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { Router, type Response } from 'express';
import { hashPassword, verifyPassword } from '../password.ts';
import { isFilled } from '../validation.ts';
import { requireUser, SESSION_COOKIE, type AuthenticatedResponse } from './require-user.ts';
import { toUser, type UserRow } from './user.ts';

export const authRoutes = (database: DatabaseSync): Router => {
  const findUser = database.prepare('SELECT * FROM users WHERE email = ?');
  const insertUser = database.prepare(
    'INSERT INTO users (name, surname, email, password_hash) VALUES (?, ?, ?, ?) RETURNING *',
  );
  const insertSession = database.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)');
  const deleteSession = database.prepare('DELETE FROM sessions WHERE token = ?');
  const findAnyUser = database.prepare('SELECT 1 FROM users LIMIT 1');
  const findInvite = database.prepare(
    'SELECT 1 FROM invites WHERE code = ? AND used_at IS NULL AND expires_at > ?',
  );
  const useInvite = database.prepare(
    `UPDATE invites SET used_by = ?, used_at = ?
      WHERE code = ? AND used_at IS NULL AND expires_at > ?`,
  );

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
    res.cookie(SESSION_COOKIE, token, { httpOnly: true, sameSite: 'lax' });
  };

  return Router()
    .post('/register', async (req, res) => {
      const { name, surname, email, password, inviteCode } = req.body ?? {};
      if (!isFilled(name, surname, email, password)) return void res.sendStatus(400);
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
    .post('/login', async (req, res) => {
      const { email, password } = req.body ?? {};
      if (!isFilled(email, password)) return void res.sendStatus(400);
      const user = findUser.get(email) as UserRow | undefined;
      if (!user || !(await verifyPassword(password, user.password_hash)))
        return void res.sendStatus(401);
      startSession(res, user);
      res.json(toUser(user));
    })
    .get('/me', requireUser(database), (_req, res: AuthenticatedResponse) => {
      res.json(toUser(res.locals.user));
    })
    .post('/logout', requireUser(database), (_req, res: AuthenticatedResponse) => {
      deleteSession.run(res.locals.token);
      res.clearCookie(SESSION_COOKIE).sendStatus(204);
    });
};
