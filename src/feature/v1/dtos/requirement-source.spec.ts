import { describe, expect, it } from 'vitest';
import { featureSourceOf, requirementSources } from './requirement-source';

const check = (kind: string, reference?: string) =>
  requirementSources.safeParse([{ kind, reference }]);

describe('where requirements are fetched from', () => {
  it('email needs nothing more: empty means the project inbox', () => {
    expect(check('EMAIL').data).toEqual([{ kind: 'EMAIL', reference: null }]);
    expect(check('EMAIL', '  ').data?.[0].reference).toBeNull();
    expect(check('EMAIL', ' client-a ').data?.[0].reference).toBe('client-a');
  });

  it('a recording, Asana and other tools need a link', () => {
    const meet = 'https://drive.google.com/file/d/1/view';
    expect(check('RECORDING', meet).success).toBe(true);
    expect(check('RECORDING').success).toBe(false);
    expect(check('ASANA', 'https://app.asana.com/0/1/2').success).toBe(true);
    expect(check('OTHER', 'https://app.clickup.com/t/1').success).toBe(true);
    for (const link of [meet, 'https://asana.com.evil.com', 'asana']) {
      expect(check('ASANA', link).success).toBe(false);
    }
  });

  it('refuses links that could run code', () => {
    for (const link of ['javascript:alert(1)', 'data:text/html,hi']) {
      expect(check('OTHER', link).success).toBe(false);
      expect(check('RECORDING', link).success).toBe(false);
    }
  });

  it('FR-FEA-2: an email or a call means it came from a client', () => {
    expect(featureSourceOf([{ kind: 'EMAIL' }])).toBe('CLIENT_EMAIL');
    expect(featureSourceOf([{ kind: 'ASANA' }, { kind: 'RECORDING' }])).toBe(
      'CLIENT_CALL',
    );
    expect(featureSourceOf([{ kind: 'ASANA' }])).toBe('INTERNAL');
    expect(featureSourceOf([])).toBe('INTERNAL');
  });
});
