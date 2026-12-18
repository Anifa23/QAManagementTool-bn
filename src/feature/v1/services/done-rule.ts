import { BugStatus, TestResult } from '../../../generated/prisma/enums';

function list(codes: string[]): string {
  if (codes.length < 2) return codes.join('');
  return `${codes.slice(0, -1).join(', ')} and ${codes[codes.length - 1]}`;
}

/**
 * BR-FEA-1: a feature is Done only with at least one test case, all of them
 * passing, and all of its bugs verified. Returns what is missing, or null.
 */
export function doneProblem(feature: {
  num?: number;
  tests: { num: number; result: TestResult }[];
  bugs: { num: number; status: BugStatus }[];
}): string | null {
  const missing: string[] = [];
  const notPassing = feature.tests.filter((t) => t.result !== TestResult.PASS);
  const notVerified = feature.bugs.filter(
    (b) => b.status !== BugStatus.VERIFIED,
  );
  if (feature.tests.length === 0) missing.push('it has no test cases');
  if (notPassing.length) {
    const codes = list(notPassing.map((t) => `T-${t.num}`));
    missing.push(
      `${codes} ${notPassing.length === 1 ? "hasn't" : "haven't"} passed`,
    );
  }
  if (notVerified.length) {
    const codes = list(notVerified.map((b) => `B-${b.num}`));
    missing.push(
      `${codes} ${notVerified.length === 1 ? "isn't" : "aren't"} verified`,
    );
  }
  if (!missing.length) return null;
  const name = feature.num ? `F-${feature.num}` : 'A new feature';
  return `${name} can't be done yet: ${list(missing)}.`;
}
