import { testDatabaseUrl } from './test-database';

// Values for booting the app in API tests. Nothing here is a real secret.
// DATABASE_URL is always replaced, so the tests can't touch the dev database.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = testDatabaseUrl();
process.env.AUTH_SECRET = 'test-only-secret';
process.env.ALLOWED_EMAIL_DOMAIN = 'growrwanda.com';
process.env.APP_URL ??= 'http://localhost:3000';
process.env.API_URL ??= 'http://localhost:4000';
process.env.REDIS_URL ??= 'redis://localhost:6379';
