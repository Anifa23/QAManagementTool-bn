import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  iso,
  line,
  optionalId,
  optionalText,
  PERSON,
  personRef,
} from '../../../common/dtos/fields';
import { Prisma } from '../../../generated/prisma/client';
import {
  FoundBy,
  Severity,
  TestKind,
  TestOrigin,
  TestResult,
} from '../../../generated/prisma/enums';

const title = line('Enter a title for the test case.');

/** FR-TST-7. Steps and expected are for manual and AI tests, code for automated ones. */
export const testCaseFields = {
  title,
  kind: z.enum(TestKind),
  steps: optionalText(),
  expected: optionalText(),
  code: optionalText(40_000),
};

export class CreateTestCaseDto extends createZodDto(
  z.strictObject({ ...testCaseFields, featureId: optionalId }),
) {}

export class UpdateTestCaseDto extends createZodDto(
  z.strictObject({
    ...testCaseFields,
    title: title.optional(),
    kind: z.enum(TestKind).optional(),
    featureId: optionalId,
  }),
) {}

export class ListTestCasesDto extends createZodDto(
  z.object({
    result: z.enum(TestResult).optional(),
    kind: z.enum(TestKind).optional(),
  }),
) {}

export class RecordResultDto extends createZodDto(
  z.strictObject({
    result: z
      .enum(TestResult)
      .exclude(['NOT_RUN'], 'Choose Pass, Fail or Blocked.'),
  }),
) {}

export const featureRef = z.object({
  id: z.uuid(),
  num: z.int(),
  title: z.string(),
});
export const FEATURE_REF = {
  select: { id: true, num: true, title: true },
} as const;

export const testCaseSchema = z.object({
  id: z.uuid(),
  projectId: z.uuid(),
  num: z.int(),
  title: z.string(),
  kind: z.enum(TestKind),
  /** Its result comes from running the script, not from a person (FR-TST-3). */
  hasScript: z.boolean(),
  origin: z.enum(TestOrigin),
  result: z.enum(TestResult),
  lastError: z.string().nullable(),
  feature: featureRef.nullable(),
  runBy: personRef.nullable(),
  runAt: z.iso.datetime().nullable(),
});

export class TestCaseDto extends createZodDto(testCaseSchema) {}

/**
 * One test in full, with its history (FR-TST-8). Lists leave the long text
 * out, so a project with hundreds of tests still loads fast (NFR-PERF-1).
 */
export class TestCaseDetailDto extends createZodDto(
  testCaseSchema.extend({
    steps: z.string().nullable(),
    expected: z.string().nullable(),
    code: z.string().nullable(),
    runs: z.array(
      z.object({
        id: z.uuid(),
        result: z.enum(TestResult),
        by: personRef.nullable(),
        byRunner: z.boolean(),
        durationMs: z.int().nullable(),
        error: z.string().nullable(),
        createdAt: z.iso.datetime(),
      }),
    ),
  }),
) {}

/** The test after recording a result, with a bug to log if it failed (BR-TST-2). */
export class RecordedResultDto extends createZodDto(
  z.object({
    test: testCaseSchema,
    bugDraft: z
      .object({
        title: z.string(),
        details: z.string(),
        severity: z.enum(Severity),
        foundBy: z.enum(FoundBy),
        testId: z.uuid(),
        featureId: z.uuid().nullable(),
      })
      .nullable(),
  }),
) {}

export const TEST_CASE_INCLUDE = {
  feature: FEATURE_REF,
  runBy: PERSON,
} satisfies Prisma.TestCaseInclude;

export type TestCaseRow = Prisma.TestCaseGetPayload<{
  include: typeof TEST_CASE_INCLUDE;
}>;

export const hasScript = (test: Pick<TestCaseRow, 'kind' | 'code'>) =>
  test.kind === TestKind.AUTOMATED && !!test.code;

export function toTestCaseDto(test: TestCaseRow) {
  return {
    id: test.id,
    projectId: test.projectId,
    num: test.num,
    title: test.title,
    kind: test.kind,
    hasScript: hasScript(test),
    origin: test.origin,
    result: test.result,
    lastError: test.lastError,
    feature: test.feature,
    runBy: test.runBy,
    runAt: iso(test.runAt),
  };
}
