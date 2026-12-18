import { TestCase } from '../../../generated/prisma/client';
import { FoundBy, Severity, TestKind } from '../../../generated/prisma/enums';

const FOUND_BY: Record<TestKind, FoundBy> = {
  AUTOMATED: FoundBy.AUTOMATED_TEST,
  AI: FoundBy.AI_CHECK,
  MANUAL: FoundBy.INTERNAL_REVIEW,
};

/** BR-TST-2: the bug form to open, already filled in, when a test fails. */
export function bugDraftFor(
  test: Pick<
    TestCase,
    | 'id'
    | 'title'
    | 'kind'
    | 'steps'
    | 'expected'
    | 'code'
    | 'lastError'
    | 'featureId'
  >,
) {
  const details =
    test.kind === TestKind.AUTOMATED
      ? [`Error: ${test.lastError ?? ''}`, test.code && `Script:\n${test.code}`]
      : [
          test.steps && `Steps:\n${test.steps}`,
          test.expected && `Expected: ${test.expected}`,
          'Actual: ',
        ];
  return {
    // Bug titles are limited to 200 characters.
    title: `Fails: ${test.title}`.slice(0, 200),
    details: details.filter(Boolean).join('\n\n'),
    severity: Severity.HIGH,
    foundBy: FOUND_BY[test.kind],
    testId: test.id,
    featureId: test.featureId,
  };
}
