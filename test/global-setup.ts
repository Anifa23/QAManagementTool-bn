import { execFileSync } from 'node:child_process';
import { testDatabaseUrl } from './test-database';

/** Creates the test database if it's missing, and applies the migrations. */
export default function setup() {
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
    stdio: 'pipe',
  });
}
