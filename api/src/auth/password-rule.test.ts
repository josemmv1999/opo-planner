import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startTestServer } from '../testing.ts';

const { request, signUp } = startTestServer();

const weak = ['Short1', 'nouppercase1', 'NOLOWERCASE1', 'NoDigitsHere'];

test('rejects weak passwords when registering', async () => {
  for (const password of weak) {
    const body = JSON.stringify({ name: 'Ana', surname: 'Gil', email: 'a@example.com', password });
    assert.equal((await request('/api/auth/register', { method: 'POST', body })).status, 400);
  }
});

test('rejects a weak new password', async () => {
  const cookie = await signUp('eva@example.com');
  for (const newPassword of weak) {
    const body = JSON.stringify({ currentPassword: 'Secret123', newPassword });
    const response = await request('/api/account/password', { method: 'PUT', cookie, body });
    assert.equal(response.status, 400);
  }
});
