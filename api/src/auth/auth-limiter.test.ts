import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startTestServer } from '../testing.ts';
import { AUTH_LIMIT } from './auth-limiter.ts';

const { request } = startTestServer({ authLimit: AUTH_LIMIT });

const attempt = async (path: string) =>
  (await request(`/api/auth${path}`, { method: 'POST', body: '{}' })).status;

for (const path of ['/login', '/register']) {
  test(`limits the attempts on ${path}`, async () => {
    for (let i = 0; i < AUTH_LIMIT; i++) assert.equal(await attempt(path), 400);
    assert.equal(await attempt(path), 429);
  });
}
