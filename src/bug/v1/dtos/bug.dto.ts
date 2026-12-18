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
  BugStatus,
  FoundBy,
  Severity,
  TestResult,
} from '../../../generated/prisma/enums';
import {
  FEATURE_REF,
  featureRef,
  testCaseFields,
} from '../../../test-case/v1/dtos/test-case.dto';

const title = line('Say what went wrong.');

const fields = {
  title,
  details: optionalText(),
  featureId: optionalId,
  assigneeId: optionalId,
  /** The test that found it. */
  testId: optionalId,
  /** For client-found bugs: link an existing check, or add a new one (BR-BUG-4). */
  regressionTestId: optionalId,
  regressionTest: z.strictObject(testCaseFields).optional(),
  /** Added to the standard for this kind of work (BR-BUG-5). */
  standardLine: optionalText(300),
};

/** FR-BUG-3. Status only changes through start, fixed, verify and reopen. */
export class CreateBugDto extends createZodDto(
  z.strictObject({
    ...fields,
    severity: z.enum(Severity).default(Severity.MEDIUM),
    foundBy: z.enum(FoundBy).default(FoundBy.INTERNAL_REVIEW),
  }),
) {}

export class UpdateBugDto extends createZodDto(
  z.strictObject({
    ...fields,
    title: title.optional(),
    severity: z.enum(Severity).optional(),
    foundBy: z.enum(FoundBy).optional(),
  }),
) {}

export class ListBugsDto extends createZodDto(
  z.object({ filter: z.enum(['open', 'client', 'all']).default('open') }),
) {}

const testRef = featureRef.extend({ result: z.enum(TestResult) });

export const bugSchema = z.object({
  id: z.uuid(),
  projectId: z.uuid(),
  num: z.int(),
  title: z.string(),
  details: z.string().nullable(),
  severity: z.enum(Severity),
  foundBy: z.enum(FoundBy),
  status: z.enum(BugStatus),
  feature: featureRef.nullable(),
  reporter: personRef,
  assignee: personRef.nullable(),
  test: testRef.nullable(),
  regressionTest: testRef.nullable(),
  fixedBy: personRef.nullable(),
  fixedAt: z.iso.datetime().nullable(),
  verifiedBy: personRef.nullable(),
  verifiedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});

export class BugDto extends createZodDto(bugSchema) {}

const TEST_REF = {
  select: { id: true, num: true, title: true, result: true },
} as const;

export const BUG_INCLUDE = {
  feature: FEATURE_REF,
  reporter: PERSON,
  assignee: PERSON,
  fixedBy: PERSON,
  verifiedBy: PERSON,
  test: TEST_REF,
  regressionTest: TEST_REF,
} satisfies Prisma.BugInclude;

export type BugRow = Prisma.BugGetPayload<{ include: typeof BUG_INCLUDE }>;

export function toBugDto(bug: BugRow) {
  return {
    id: bug.id,
    projectId: bug.projectId,
    num: bug.num,
    title: bug.title,
    details: bug.details,
    severity: bug.severity,
    foundBy: bug.foundBy,
    status: bug.status,
    feature: bug.feature,
    reporter: bug.reporter,
    assignee: bug.assignee,
    test: bug.test,
    regressionTest: bug.regressionTest,
    fixedBy: bug.fixedBy,
    fixedAt: iso(bug.fixedAt),
    verifiedBy: bug.verifiedBy,
    verifiedAt: iso(bug.verifiedAt),
    createdAt: bug.createdAt.toISOString(),
  };
}
