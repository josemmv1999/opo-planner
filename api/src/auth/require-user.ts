import type { DatabaseSync } from 'node:sqlite';
import type { CookieOptions, NextFunction, Request, Response } from 'express';
import { idleLimit } from './sessions.ts';
import type { UserRow } from './user.ts';

export const SESSION_COOKIE = 'session';

export const sessionCookieOptions = (): CookieOptions => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
});

type SessionUserRow = UserRow & { is_expired: number; is_stale: number };

export type AuthenticatedResponse = Response<unknown, { user: UserRow; token: string }>;

export const readSessionToken = (req: Request): string | undefined =>
  req.headers.cookie
    ?.split(';')
    .map((cookie) => cookie.trim().split('='))
    .find(([name]) => name === SESSION_COOKIE)?.[1];

export const requireUser = (database: DatabaseSync) => {
  const findSessionUser = database.prepare(
    `SELECT users.*,
        sessions.last_used_at < datetime('now', ?) AS is_expired,
        sessions.last_used_at < datetime('now', '-1 hour') AS is_stale
      FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token = ?`,
  );
  const touchSession = database.prepare(
    'UPDATE sessions SET last_used_at = CURRENT_TIMESTAMP WHERE token = ?',
  );
  const deleteSession = database.prepare('DELETE FROM sessions WHERE token = ?');

  return (req: Request, res: AuthenticatedResponse, next: NextFunction): void => {
    const token = readSessionToken(req);
    const user = token
      ? (findSessionUser.get(idleLimit(), token) as SessionUserRow | undefined)
      : undefined;
    if (!token || !user) return void res.sendStatus(401);
    if (user.is_expired) {
      deleteSession.run(token);
      return void res.sendStatus(401);
    }
    if (user.is_stale) touchSession.run(token);
    res.locals = { user, token };
    next();
  };
};
