import { describe, expect, it } from 'vitest';
import { featureSourceOf, requirementSources } from './requirement-source';

const check = (source: object) => requirementSources.safeParse([source]);
const problems = (source: object) =>
  check(source).error?.issues.map(({ path, message }) => [path[1], message]);

describe('where requirements are fetched from', () => {
  it('an email needs its subject, and may name a mailbox', () => {
    const email = { kind: 'EMAIL', subject: ' Opening hours ' };
    expect(check(email).data).toEqual([
      { kind: 'EMAIL', subject: 'Opening hours', reference: null },
    ]);
    const reference = 'info@growrwanda.com';
    expect(check({ ...email, reference }).data?.[0]).toMatchObject({
      reference,
    });
    for (const subject of [undefined, null, '  ']) {
      expect(problems({ kind: 'EMAIL', subject })).toEqual([
        ['subject', 'Enter the subject of the email.'],
      ]);
    }
    for (const wrong of ['client-a', 'info.growrwanda.com', 'a@b@c.com']) {
      expect(problems({ ...email, reference: wrong })).toEqual([
        ['reference', 'Enter the full email address of the mailbox.'],
      ]);
    }
  });

  it('a recording needs the name of the meeting, and may have a link', () => {
    const call = { kind: 'RECORDING', subject: 'Kick-off with Client A' };
    const reference = 'https://drive.google.com/file/d/1/view';
    expect(check(call).data).toEqual([{ ...call, reference: null }]);
    expect(check({ ...call, reference }).success).toBe(true);
    expect(problems({ kind: 'RECORDING', reference })).toEqual([
      ['subject', 'Enter the name of the meeting.'],
    ]);
    expect(problems({ ...call, reference: 'in my drive' })).toEqual([
      ['reference', 'Paste the link to the recording or its transcript.'],
    ]);
  });

  it('Asana and other tools need a link', () => {
    const task = 'https://app.asana.com/0/1/2';
    expect(check({ kind: 'ASANA', reference: task }).success).toBe(true);
    expect(check({ kind: 'OTHER', reference: task }).success).toBe(true);
    expect(check({ kind: 'OTHER' }).success).toBe(false);
    for (const reference of [
      'https://app.clickup.com/t/1',
      'https://asana.com.evil.com',
      'asana',
      undefined,
    ]) {
      expect(check({ kind: 'ASANA', reference }).success).toBe(false);
    }
  });

  it('refuses links that could run code', () => {
    for (const reference of ['javascript:alert(1)', 'data:text/html,hi']) {
      for (const kind of ['RECORDING', 'ASANA', 'OTHER']) {
        expect(check({ kind, subject: 'Call', reference }).success).toBe(false);
      }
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
