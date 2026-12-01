import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startTestServer } from '../testing.ts';
import { deleteIdleSessions } from './sessions.ts';

const { database, request, signUp } = startTestServer();

const logIn = (email: string) =>
  request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password: 'Secret123' }),
  });

const cookieOf = (response: Response) => (response.headers.get('set-cookie') ?? '').split(';')[0];

const status = async (cookie: string) => (await request('/api/auth/me', { cookie })).status;

const tokenOf = (cookie: string) => cookie.split('=')[1];

const setLastUsed = (cookie: string, modifier: string) =>
  database
    .prepare("UPDATE sessions SET last_used_at = datetime('now', ?) WHERE token = ?")
    .run(modifier, tokenOf(cookie));

const sessionOf = (cookie: string) =>
  database
    .prepare(
      "SELECT last_used_at > datetime('now', '-1 minute') AS is_fresh FROM sessions WHERE token = ?",
    )
    .get(tokenOf(cookie)) as { is_fresh: number } | undefined;

test('rejects and deletes a session idle for more than 30 days', async () => {
  const cookie = await signUp('idle@example.com');
  setLastUsed(cookie, '-31 days');
  assert.equal(await status(cookie), 401);
  assert.equal(sessionOf(cookie), undefined);
});

test('reads the idle limit from the environment', async () => {
  const cookie = await signUp('short@example.com');
  setLastUsed(cookie, '-2 days');
  process.env.SESSION_MAX_IDLE_DAYS = '1';
  assert.equal(await status(cookie), 401);
  delete process.env.SESSION_MAX_IDLE_DAYS;
});

test('updates the last use at most once an hour', async () => {
  const cookie = await signUp('active@example.com');
  setLastUsed(cookie, '-30 minutes');
  assert.equal(await status(cookie), 200);
  assert.equal(sessionOf(cookie)?.is_fresh, 0);
  setLastUsed(cookie, '-2 hours');
  assert.equal(await status(cookie), 200);
  assert.equal(sessionOf(cookie)?.is_fresh, 1);
});

test('cleans up only the idle sessions', async () => {
  const idle = await signUp('old@example.com');
  const recent = await signUp('recent@example.com');
  setLastUsed(idle, '-31 days');
  deleteIdleSessions(database);
  assert.equal(sessionOf(idle), undefined);
  assert.ok(sessionOf(recent));
});

test('marks the cookie as secure only in production', async () => {
  await signUp('cookie@example.com');
  assert.doesNotMatch((await logIn('cookie@example.com')).headers.get('set-cookie') ?? '', /Secure/);
  process.env.NODE_ENV = 'production';
  const login = await logIn('cookie@example.com');
  assert.match(login.headers.get('set-cookie') ?? '', /HttpOnly; Secure; SameSite=Lax/);
  const logout = await request('/api/auth/logout', { method: 'POST', cookie: cookieOf(login) });
  assert.match(logout.headers.get('set-cookie') ?? '', /Secure/);
  delete process.env.NODE_ENV;
});

test('revokes every session of the user', async () => {
  const first = await signUp('all@example.com');
  const second = cookieOf(await logIn('all@example.com'));
  const other = await signUp('bystander@example.com');
  const response = await request('/api/account/sessions/revoke-all', {
    method: 'POST',
    cookie: first,
  });
  assert.equal(response.status, 204);
  assert.match(response.headers.get('set-cookie') ?? '', /^session=;/);
  assert.equal(await status(first), 401);
  assert.equal(await status(second), 401);
  assert.equal(await status(other), 200);
});

test('keeps only the current session after changing the password', async () => {
  const current = await signUp('change@example.com');
  const other = cookieOf(await logIn('change@example.com'));
  const response = await request('/api/account/password', {
    method: 'PUT',
    cookie: current,
    body: JSON.stringify({ currentPassword: 'Secret123', newPassword: 'Newpass123' }),
  });
  assert.equal(response.status, 204);
  assert.equal(await status(current), 200);
  assert.equal(await status(other), 401);
});
