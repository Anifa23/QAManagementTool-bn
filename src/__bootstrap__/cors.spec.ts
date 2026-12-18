import { describe, expect, it } from 'vitest';
import { corsAllowedOrigins, corsOptions } from './cors';

function isAllowed(origins: string[], origin: string | undefined) {
  let result: boolean | undefined;
  const check = corsOptions(origins).origin as (
    origin: string | undefined,
    callback: (error: Error | null, allow?: boolean) => void,
  ) => void;
  check(origin, (_error, allow) => {
    result = allow;
  });
  return result;
}

describe('corsAllowedOrigins', () => {
  it('allows localhost outside production', () => {
    const origins = corsAllowedOrigins({
      appUrl: 'https://qa.example.com/',
      environment: 'staging',
    });
    expect(origins).toEqual([
      'https://qa.example.com',
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ]);
  });

  it('allows only the web app in production', () => {
    const origins = corsAllowedOrigins({
      appUrl: 'https://qa.example.com',
      environment: 'production',
    });
    expect(origins).toEqual(['https://qa.example.com']);
  });
});

describe('corsOptions', () => {
  const origins = ['https://qa.example.com'];

  it('accepts the web app and requests without an origin', () => {
    expect(isAllowed(origins, 'https://qa.example.com')).toBe(true);
    expect(isAllowed(origins, undefined)).toBe(true);
  });

  it('refuses any other origin', () => {
    expect(isAllowed(origins, 'https://evil.example.com')).toBe(false);
    expect(isAllowed(origins, 'https://qa.example.com.evil.com')).toBe(false);
  });
});
