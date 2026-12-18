import { describe, expect, it } from 'vitest';
import { validateEnv } from './app.module.config';

const base = {
  APP_URL: 'http://localhost:3000',
  API_URL: 'http://localhost:4000',
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  AUTH_SECRET: 'secret',
};

describe('validateEnv', () => {
  it('fills the defaults from the requirements', () => {
    const env = validateEnv(base);
    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(4000);
    expect(env.ALLOWED_EMAIL_DOMAIN).toBe('growrwanda.com');
    expect(env.AI_MAX_SOURCE_CHARS).toBe(120000);
    expect(env.AI_MAX_CODE_CHARS).toBe(40000);
    expect(env.RUNNER_TIMEOUT_MS).toBe(5000);
  });

  it('turns numbers written as text into numbers', () => {
    const env = validateEnv({ ...base, PORT: '4100', RUNNER_CPUS: '0.25' });
    expect(env.PORT).toBe(4100);
    expect(env.RUNNER_CPUS).toBe(0.25);
  });

  it('treats a blank optional value as not set', () => {
    const env = validateEnv({ ...base, ANTHROPIC_API_KEY: '', SENTRY_DSN: '' });
    expect(env.ANTHROPIC_API_KEY).toBeUndefined();
    expect(env.SENTRY_DSN).toBeUndefined();
  });

  it('names the variable that is missing', () => {
    const { DATABASE_URL: _removed, ...withoutDb } = base;
    expect(() => validateEnv(withoutDb)).toThrow(/DATABASE_URL/);
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(() => validateEnv({ ...base, NODE_ENV: 'prod' })).toThrow(
      /NODE_ENV/,
    );
  });

  it('NFR-SEC-4: refuses a weak or example secret outside development', () => {
    const example = 'dev-only-secret-not-for-deployment';
    const real = 'k3J9sLq0vX7pR2tY5wZ8aB1cD4eF6gH0';
    expect(() => validateEnv({ ...base, AUTH_SECRET: example })).not.toThrow();
    for (const NODE_ENV of ['staging', 'production']) {
      for (const AUTH_SECRET of ['secret', example]) {
        expect(() => validateEnv({ ...base, NODE_ENV, AUTH_SECRET })).toThrow(
          /AUTH_SECRET/,
        );
      }
      expect(() =>
        validateEnv({ ...base, NODE_ENV, AUTH_SECRET: real }),
      ).not.toThrow();
    }
  });
});
