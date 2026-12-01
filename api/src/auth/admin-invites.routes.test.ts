import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { createInvite, startTestServer } from '../testing.ts';

const { database, request, signUp } = startTestServer();

const register = (email: string, inviteCode?: string) =>
  request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name: 'Eva', surname: 'Gil', email, password: 'Secret123', inviteCode }),
  });

const createdInvite = async (cookie: string) =>
  (await (await request('/api/admin/invites', { method: 'POST', cookie })).json()) as {
    code: string;
    expiresAt: string;
  };

const listInvites = async (cookie: string) =>
  (await (await request('/api/admin/invites', { cookie })).json()) as {
    code: string;
    status: string;
    createdBy: string;
    usedBy: string | null;
  }[];

const expiredInvite = () => createInvite(database, new Date(Date.now() - 1000).toISOString());

let admin: string;

before(async () => {
  assert.equal((await register('first@example.com')).status, 201);
  admin = await signUp('admin@example.com', { isAdmin: true });
});

test('does not make the first user an admin', () => {
  const first = database
    .prepare('SELECT is_admin FROM users WHERE email = ?')
    .get('first@example.com') as { is_admin: number };
  assert.equal(first.is_admin, 0);
});

test('rejects registering without a valid invite', async () => {
  assert.equal((await register('none@example.com')).status, 403);
  assert.equal((await register('made-up@example.com', 'made-up')).status, 403);
  assert.equal((await register('expired@example.com', expiredInvite())).status, 403);
  assert.equal((await register('first@example.com')).status, 403);
});

test('uses an invite only once', async () => {
  const { code, expiresAt } = await createdInvite(admin);
  assert.match(code, /^[\w-]{32}$/);
  const days = (Date.parse(expiresAt) - Date.now()) / (24 * 60 * 60 * 1000);
  assert.ok(days > 6.9 && days <= 7);

  assert.equal((await register('guest@example.com', code)).status, 201);
  assert.equal((await register('other@example.com', code)).status, 403);
  const invite = (await listInvites(admin)).find((item) => item.code === code);
  assert.equal(invite?.status, 'used');
  assert.equal(invite?.createdBy, 'admin@example.com');
  assert.equal(invite?.usedBy, 'guest@example.com');
});

test('creates a single user when two registrations share an invite', async () => {
  const { code } = await createdInvite(admin);
  const responses = await Promise.all(
    ['one@example.com', 'two@example.com'].map((email) => register(email, code)),
  );
  assert.deepEqual(responses.map(({ status }) => status).sort(), [201, 403]);
});

test('revokes only pending invites', async () => {
  const { code } = await createdInvite(admin);
  const revoke = () => request(`/api/admin/invites/${code}`, { method: 'DELETE', cookie: admin });
  assert.equal((await revoke()).status, 204);
  assert.equal((await register('revoked@example.com', code)).status, 403);
  assert.equal((await revoke()).status, 404);
});

test('lists the status of expired and pending invites', async () => {
  const expired = expiredInvite();
  const { code } = await createdInvite(admin);
  const invites = await listInvites(admin);
  assert.equal(invites.find((item) => item.code === expired)?.status, 'expired');
  assert.equal(invites.find((item) => item.code === code)?.status, 'pending');
});

test('is only for admins', async () => {
  const cookie = await signUp('user@example.com');
  for (const [path, method] of [
    ['/api/admin/invites', 'GET'],
    ['/api/admin/invites', 'POST'],
    ['/api/admin/invites/code', 'DELETE'],
  ]) {
    assert.equal((await request(path, { method, cookie })).status, 403);
    assert.equal((await request(path, { method })).status, 401);
  }
});
