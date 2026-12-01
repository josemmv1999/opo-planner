import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { createApp } from '../app.ts';
import { openDatabase } from '../database.ts';
import { createInvite } from '../testing.ts';

const database = openDatabase(':memory:');
let server: Server;
let baseUrl: string;

const post = (path: string, body: object): Promise<Response> =>
  fetch(`${baseUrl}/api/auth${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

const ana = { name: 'Ana', surname: 'López', email: 'ana@example.com', password: 'secret123' };

before(() => {
  server = createApp(database).listen(0);
  baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;
});

after(() => server.close());

test('registers a user and starts a session', async () => {
  const response = await post('/register', ana);
  assert.equal(response.status, 201);
  assert.match(response.headers.get('set-cookie') ?? '', /^session=\w+;.*HttpOnly/);
  assert.deepEqual(await response.json(), {
    name: 'Ana',
    surname: 'López',
    email: 'ana@example.com',
    hasCompletedOnboarding: false,
    isAdmin: false,
  });
});

test('rejects a repeated email and missing fields', async () => {
  const repeated = { ...ana, email: 'ANA@example.com', inviteCode: createInvite(database) };
  assert.equal((await post('/register', repeated)).status, 409);
  assert.equal((await post('/register', { ...ana, name: ' ' })).status, 400);
});

test('logs in only with the right password', async () => {
  const response = await post('/login', { email: ana.email, password: ana.password });
  assert.equal(response.status, 200);
  assert.ok(response.headers.get('set-cookie'));
  assert.equal((await post('/login', { email: ana.email, password: 'wrong' })).status, 401);
  assert.equal((await post('/login', { email: 'nobody@example.com', password: 'x' })).status, 401);
});

const sessionCookie = async (): Promise<string> => {
  const response = await post('/login', { email: ana.email, password: ana.password });
  return (response.headers.get('set-cookie') ?? '').split(';')[0];
};

test('returns the current user only with a valid session', async () => {
  const cookie = await sessionCookie();
  const response = await fetch(`${baseUrl}/api/auth/me`, { headers: { cookie } });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).email, ana.email);
  assert.equal((await fetch(`${baseUrl}/api/auth/me`)).status, 401);
  assert.equal(
    (await fetch(`${baseUrl}/api/auth/me`, { headers: { cookie: 'session=fake' } })).status,
    401,
  );
});

test('logs out and closes the session', async () => {
  const cookie = await sessionCookie();
  const response = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: { cookie },
  });
  assert.equal(response.status, 204);
  assert.equal((await fetch(`${baseUrl}/api/auth/me`, { headers: { cookie } })).status, 401);
});
