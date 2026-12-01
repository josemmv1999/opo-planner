import type { DatabaseSync } from 'node:sqlite';

// SQLite date modifier: sessions last used before it have expired.
export const idleLimit = (): string =>
  `-${Number(process.env.SESSION_MAX_IDLE_DAYS) || 30} days`;

export const deleteIdleSessions = (database: DatabaseSync): void => {
  database.prepare("DELETE FROM sessions WHERE last_used_at < datetime('now', ?)").run(idleLimit());
};

export const scheduleSessionCleanup = (database: DatabaseSync): void => {
  deleteIdleSessions(database);
  setInterval(() => deleteIdleSessions(database), 24 * 60 * 60 * 1000).unref();
};
