import { BugStatus, TestResult } from '../../../generated/prisma/enums';

export type BugAction = 'start' | 'fixed' | 'verify' | 'reopen';

/** FR-BUG-4: where each action starts, and how to explain a wrong start. */
const STEPS: Record<BugAction, { from: BugStatus; refusal: string }> = {
  start: { from: BugStatus.OPEN, refusal: 'Only an open bug can be started' },
  fixed: {
    from: BugStatus.FIXING,
    refusal: 'Only a bug being fixed can be marked fixed',
  },
  verify: {
    from: BugStatus.FIXED,
    refusal: 'Only a fixed bug can be verified',
  },
  reopen: {
    from: BugStatus.FIXED,
    refusal: 'Only a fixed bug can be reopened',
  },
};

const STATUS_WORDS: Record<BugStatus, string> = {
  OPEN: 'open',
  FIXING: 'being fixed',
  FIXED: 'fixed',
  VERIFIED: 'verified',
};

/** Why this step can't be taken from the bug's current status, or null. */
export function stepProblem(
  bug: { num: number; status: BugStatus },
  action: BugAction,
): string | null {
  const { from, refusal } = STEPS[action];
  if (bug.status === from) return null;
  return `${refusal}. B-${bug.num} is ${STATUS_WORDS[bug.status]}. Someone may have just changed it.`;
}

/** BR-BUG-1: the person who fixed a bug can't verify it. */
export function verifierProblem(
  bug: { num: number; fixedById: string | null },
  verifierId: string,
): string | null {
  return bug.fixedById === verifierId
    ? `You fixed B-${bug.num}, so someone else has to verify it.`
    : null;
}

/**
 * BR-BUG-2: an automated test linked to the bug must have passed since the fix.
 *
 * TODO(phase 4): run the test here first, once the test runner exists. Until
 * then this reads its latest result, so it can refuse too much but never
 * lets an unproven fix through.
 */
export function automatedTestProblem(
  bug: { num: number; fixedAt: Date | null },
  test: { num: number; result: TestResult; runAt: Date | null },
): string | null {
  if (test.result === TestResult.FAIL) {
    return `T-${test.num} still fails, so B-${bug.num} can't be verified yet.`;
  }
  const passedSinceFix =
    test.result === TestResult.PASS &&
    !!test.runAt &&
    !!bug.fixedAt &&
    test.runAt > bug.fixedAt;
  return passedSinceFix
    ? null
    : `T-${test.num} hasn't passed since the fix, so B-${bug.num} can't be verified yet.`;
}

/** BR-BUG-5: `[Client correction 3 Dec] Check the closing time`. */
export function clientCorrectionLine(line: string, date: Date): string {
  const day = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Africa/Kigali',
  }).format(date);
  // A standard holds one check per line.
  return `[Client correction ${day}] ${line.replace(/\s+/g, ' ').trim()}`;
}
