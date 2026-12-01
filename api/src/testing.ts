import { randomUUID } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { after } from 'node:test';
import { createApp } from './app.ts';
import { makeAdmin } from './auth/make-admin.ts';
import { openDatabase } from './database.ts';

export interface TestServer {
  database: DatabaseSync;
  request: (path: string, init?: RequestInit & { cookie?: string }) => Promise<Response>;
  signUp: (email: string, options?: { isAdmin?: boolean }) => Promise<string>;
}

// Returns undefined on an empty database, where registering needs no invite.
export const createInvite = (
  database: DatabaseSync,
  expiresAt = new Date(Date.now() + 60_000).toISOString(),
): string | undefined => {
  const creator = database.prepare('SELECT id FROM users LIMIT 1').get() as
    { id: number } | undefined;
  if (!creator) return undefined;
  const code = randomUUID();
  database
    .prepare('INSERT INTO invites (code, created_by, expires_at) VALUES (?, ?, ?)')
    .run(code, creator.id, expiresAt);
  return code;
};

// Tests sign up many users, so the rate limit is out of the way unless a test sets it.
export const startTestServer = ({ authLimit = 1000 } = {}): TestServer => {
  const database = openDatabase(':memory:');
  const uploadsDir = mkdtempSync(join(tmpdir(), 'opo-uploads-'));
  const server = createApp(database, undefined, uploadsDir, { authLimit }).listen(0);
  after(() => server.close());
  const baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;

  const request: TestServer['request'] = (path, { cookie, body, headers, ...init } = {}) =>
    fetch(`${baseUrl}${path}`, {
      ...init,
      body,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(headers as Record<string, string>),
        ...(cookie ? { cookie } : {}),
      },
    });

  const signUp: TestServer['signUp'] = async (email, { isAdmin = false } = {}) => {
    const body = JSON.stringify({
      name: 'Test',
      surname: 'User',
      email,
      password: 'Secret123',
      inviteCode: createInvite(database),
    });
    const response = await request('/api/auth/register', { method: 'POST', body });
    if (isAdmin) makeAdmin(database, email);
    return (response.headers.get('set-cookie') ?? '').split(';')[0];
  };

  return { database, request, signUp };
};
