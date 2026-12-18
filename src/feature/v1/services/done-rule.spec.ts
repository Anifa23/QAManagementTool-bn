import { describe, expect, it } from 'vitest';
import { doneProblem } from './done-rule';

const pass = (num: number) => ({ num, result: 'PASS' as const });
const verified = { num: 1, status: 'VERIFIED' as const };

describe('doneProblem', () => {
  it('BR-FEA-1: allows Done when every test passes and every bug is verified', () => {
    expect(
      doneProblem({ num: 3, tests: [pass(1), pass(2)], bugs: [verified] }),
    ).toBeNull();
    expect(doneProblem({ num: 3, tests: [pass(1)], bugs: [] })).toBeNull();
  });

  it('BR-FEA-1: needs at least one test case', () => {
    expect(doneProblem({ num: 3, tests: [], bugs: [] })).toBe(
      "F-3 can't be done yet: it has no test cases.",
    );
  });

  it('BR-FEA-1: not run and blocked count as not passing, and the message names them', () => {
    expect(
      doneProblem({
        num: 3,
        tests: [
          pass(1),
          { num: 4, result: 'NOT_RUN' },
          { num: 7, result: 'BLOCKED' },
        ],
        bugs: [verified, { num: 2, status: 'FIXED' }],
      }),
    ).toBe(
      "F-3 can't be done yet: T-4 and T-7 haven't passed and B-2 isn't verified.",
    );
  });
});
