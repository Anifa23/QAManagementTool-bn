import { describe, expect, it } from 'vitest';
import {
  automatedTestProblem,
  BugAction,
  clientCorrectionLine,
  stepProblem,
  verifierProblem,
} from './bug-rules';

describe('bug rules', () => {
  it('FR-BUG-4: each step works only from the status before it', () => {
    const allowed: Record<BugAction, string> = {
      start: 'OPEN',
      fixed: 'FIXING',
      verify: 'FIXED',
      reopen: 'FIXED',
    };
    for (const [action, from] of Object.entries(allowed)) {
      for (const status of ['OPEN', 'FIXING', 'FIXED', 'VERIFIED'] as const) {
        const problem = stepProblem({ num: 2, status }, action as BugAction);
        expect(problem === null).toBe(status === from);
      }
    }
  });

  it('BR-BUG-1: the fixer cannot verify', () => {
    expect(verifierProblem({ num: 2, fixedById: 'a' }, 'a')).toMatch(
      /someone else has to verify/,
    );
    expect(verifierProblem({ num: 2, fixedById: 'a' }, 'b')).toBeNull();
  });

  it('BR-BUG-2: an automated test must have passed after the fix', () => {
    const bug = { num: 2, fixedAt: new Date('2026-12-10T10:00:00Z') };
    const before = new Date('2026-12-10T09:00:00Z');
    const after = new Date('2026-12-10T11:00:00Z');
    expect(
      automatedTestProblem(bug, { num: 5, result: 'PASS', runAt: after }),
    ).toBeNull();
    expect(
      automatedTestProblem(bug, { num: 5, result: 'FAIL', runAt: after }),
    ).toBe("T-5 still fails, so B-2 can't be verified yet.");
    for (const test of [
      { num: 5, result: 'PASS' as const, runAt: before },
      { num: 5, result: 'NOT_RUN' as const, runAt: null },
      { num: 5, result: 'BLOCKED' as const, runAt: after },
    ]) {
      expect(automatedTestProblem(bug, test)).toMatch(
        /hasn't passed since the fix/,
      );
    }
  });

  it('BR-BUG-5: writes the correction on one line, dated in Kigali time', () => {
    expect(
      clientCorrectionLine(
        ' Check the\nclosing time ',
        new Date('2026-12-02T23:30:00Z'),
      ),
    ).toBe('[Client correction 3 Dec] Check the closing time');
  });
});
