import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { startTestServer } from '../testing.ts';
import { createResetPath } from './password-reset.ts';

const { database, request, signUp } = startTestServer();

let admin: string;

before(async () => {
  admin = await signUp('admin@example.com', { isAdmin: true });
});

const idOf = (email: string) =>
  (database.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number }).id;

const createReset = async (email: string, cookie = admin) =>
  request(`/api/admin/users/${idOf(email)}/password-reset`, { method: 'POST', cookie });

const tokenFor = async (email: string) =>
  ((await (await createReset(email)).json()) as { token: string }).token;

const reset = async (token: string, password = 'Newpass123') =>
  (
    await request('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, password }),
    })
  ).status;

const logIn = (email: string, password: string) =>
  request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });

test('changes the password once and closes every session', async () => {
  const cookie = await signUp('ana@example.com');
  const token = await tokenFor('ana@example.com');
  assert.equal(await reset(token), 204);
  assert.equal((await request('/api/auth/me', { cookie })).status, 401);
  assert.equal((await logIn('ana@example.com', 'Secret123')).status, 401);
  assert.equal((await logIn('ana@example.com', 'Newpass123')).status, 200);
  assert.equal(await reset(token, 'Another123'), 403);
});

test('rejects expired and made up tokens', async () => {
  await signUp('eva@example.com');
  const token = await tokenFor('eva@example.com');
  database
    .prepare('UPDATE password_resets SET expires_at = ? WHERE user_id = ?')
    .run(new Date(Date.now() - 1000).toISOString(), idOf('eva@example.com'));
  assert.equal(await reset(token), 403);
  assert.equal(await reset('made-up'), 403);
  assert.equal(await reset(''), 400);
  assert.equal(await reset(token, 'weak'), 400);
});

test('keeps only the last link of a user', async () => {
  await signUp('luis@example.com');
  const first = await tokenFor('luis@example.com');
  const second = await tokenFor('luis@example.com');
  assert.equal(await reset(first), 403);
  assert.equal(await reset(second), 204);
});

test('never stores the token in clear', async () => {
  await signUp('hash@example.com');
  const response = await createReset('hash@example.com');
  const { token, expiresAt } = (await response.json()) as { token: string; expiresAt: string };
  const minutes = (Date.parse(expiresAt) - Date.now()) / 60_000;
  assert.ok(minutes > 59 && minutes <= 60);
  const rows = JSON.stringify(database.prepare('SELECT * FROM password_resets').all());
  assert.ok(!rows.includes(token));
});

test('creates the path of the command line script', async () => {
  await signUp('script@example.com');
  const path = createResetPath(database, 'SCRIPT@example.com') ?? '';
  assert.match(path, /^\/reset-password\?token=[\w-]{43}$/);
  assert.equal(await reset(path.split('=')[1]), 204);
  assert.equal(createResetPath(database, 'nobody@example.com'), null);
});

test('lists users and creates links only for admins', async () => {
  const cookie = await signUp('user@example.com');
  const users = (await (await request('/api/admin/users', { cookie: admin })).json()) as {
    email: string;
    isAdmin: boolean;
    createdAt: string;
  }[];
  const listed = users.find(({ email }) => email === 'admin@example.com');
  assert.equal(listed?.isAdmin, true);
  assert.ok(!Number.isNaN(Date.parse(listed?.createdAt ?? '')));
  assert.equal((await request('/api/admin/users', { cookie })).status, 403);
  assert.equal((await createReset('admin@example.com', cookie)).status, 403);
  assert.equal((await createReset('admin@example.com', '')).status, 401);
  const missing = await request('/api/admin/users/999/password-reset', {
    method: 'POST',
    cookie: admin,
  });
  assert.equal(missing.status, 404);
});
