import { randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { Router } from 'express';
import { requireAdmin } from './require-admin.ts';
import { requireUser, type AuthenticatedResponse } from './require-user.ts';

const INVITE_DAYS = 7;

interface InviteRow {
  code: string;
  created_by: string;
  expires_at: string;
  used_by: string | null;
  used_at: string | null;
}

const toInvite = ({ code, created_by, expires_at, used_by, used_at }: InviteRow) => ({
  code,
  status: used_at ? 'used' : expires_at > new Date().toISOString() ? 'pending' : 'expired',
  createdBy: created_by,
  expiresAt: expires_at,
  usedBy: used_by,
  usedAt: used_at,
});

export const adminInvitesRoutes = (database: DatabaseSync): Router => {
  const insertInvite = database.prepare(
    'INSERT INTO invites (code, created_by, expires_at) VALUES (?, ?, ?)',
  );
  const listInvites = database.prepare(
    `SELECT invites.code, invites.expires_at, invites.used_at,
        creator.email AS created_by, guest.email AS used_by
      FROM invites
      JOIN users AS creator ON creator.id = invites.created_by
      LEFT JOIN users AS guest ON guest.id = invites.used_by
      ORDER BY invites.created_at DESC, invites.rowid DESC`,
  );
  const deletePendingInvite = database.prepare(
    'DELETE FROM invites WHERE code = ? AND used_at IS NULL AND expires_at > ?',
  );

  return Router()
    .use(requireUser(database), requireAdmin)
    .post('/', (_req, res: AuthenticatedResponse) => {
      const code = randomBytes(24).toString('base64url');
      const expiresAt = new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000).toISOString();
      insertInvite.run(code, res.locals.user.id, expiresAt);
      res.status(201).json({ code, expiresAt });
    })
    .get('/', (_req, res) => {
      res.json((listInvites.all() as unknown as InviteRow[]).map(toInvite));
    })
    .delete('/:code', (req, res) => {
      const { changes } = deletePendingInvite.run(String(req.params.code), new Date().toISOString());
      res.sendStatus(changes ? 204 : 404);
    });
};
