import type { DatabaseSync } from 'node:sqlite';
import { Router } from 'express';
import { createPasswordReset } from './password-reset.ts';
import { requireAdmin } from './require-admin.ts';
import { requireUser, type AuthenticatedResponse } from './require-user.ts';
import type { UserRow } from './user.ts';

type ListedUserRow = UserRow & { created_at: string };

export const adminUsersRoutes = (database: DatabaseSync): Router => {
  const listUsers = database.prepare('SELECT * FROM users ORDER BY name, surname, id');
  const findUser = database.prepare('SELECT id FROM users WHERE id = ?');

  return Router()
    .use(requireUser(database), requireAdmin)
    .get('/', (_req, res) => {
      res.json(
        (listUsers.all() as unknown as ListedUserRow[]).map(
          ({ id, name, surname, email, is_admin, created_at }) => ({
            id,
            name,
            surname,
            email,
            isAdmin: !!is_admin,
            // CURRENT_TIMESTAMP is UTC without a zone
            createdAt: `${created_at.replace(' ', 'T')}Z`,
          }),
        ),
      );
    })
    .post('/:id/password-reset', (req, res: AuthenticatedResponse) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || !findUser.get(id)) return void res.sendStatus(404);
      res.status(201).json(createPasswordReset(database, id, res.locals.user.id));
    });
};
