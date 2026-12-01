import { createResetPath } from './auth/password-reset.ts';
import { DB_FILE, openDatabase } from './database.ts';

const email = process.argv[2];

if (!email) {
  console.error('Usage: npm run reset-link -- <email>');
  process.exit(1);
}

const path = createResetPath(openDatabase(DB_FILE), email);

if (!path) {
  console.error(`No user with email ${email}`);
  process.exit(1);
}

console.log(`Open this path on your site within an hour:\n${path}`);
