import { describe, expect, it } from 'vitest';
import { ANY_DOMAIN, isAllowedEmail } from './email-domain';

describe('isAllowedEmail', () => {
  it('NFR-SEC-1: allows the company domain, and no look-alikes of it', () => {
    const allowed = (email: string) => isAllowedEmail(email, 'growrwanda.com');
    expect(allowed('kay@growrwanda.com')).toBe(true);
    expect(allowed(' Kay@GrowRwanda.com ')).toBe(true);
    for (const email of [
      'kay@gmail.com',
      'kay@growrwanda.com.evil.com',
      'kay@notgrowrwanda.com',
      'kay@mail.growrwanda.com',
      'kay@evil.com@growrwanda.com',
      '@growrwanda.com',
      'growrwanda.com',
    ]) {
      expect(allowed(email), email).toBe(false);
    }
  });

  it('allows any address when the setting says so, but still only addresses', () => {
    expect(isAllowedEmail('kay@gmail.com', ANY_DOMAIN)).toBe(true);
    for (const email of ['kay', 'kay@', '@gmail.com', 'a@b@c.com', '']) {
      expect(isAllowedEmail(email, ANY_DOMAIN), email).toBe(false);
    }
  });
});
