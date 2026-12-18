import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { bugSchema } from '../../../bug/v1/dtos/bug.dto';
import {
  line,
  optionalId,
  optionalText,
  PERSON,
  personRef,
} from '../../../common/dtos/fields';
import { Prisma } from '../../../generated/prisma/client';
import {
  BugStatus,
  FeatureSource,
  FeatureStatus,
  Priority,
  TestResult,
} from '../../../generated/prisma/enums';
import { testCaseSchema } from '../../../test-case/v1/dtos/test-case.dto';
import {
  DEFAULT_REQUIREMENT_SOURCES,
  requirementSources,
  requirementSourceSchema,
} from './requirement-source';

const title = line('Enter a title for the feature.');
/** One testable criterion per item. Blank lines from the form are dropped. */
const acceptance = z
  .array(z.string().trim().max(500))
  .max(50)
  .transform((lines) => lines.filter(Boolean));

const fields = {
  title,
  description: optionalText(),
  ownerId: optionalId,
  openQuestion: optionalText(2000),
};

/** A feature added together with its project: the rest can be filled in later. */
export const newProjectFeature = z.strictObject({
  title,
  description: optionalText(),
  requirementSources: requirementSources.default(DEFAULT_REQUIREMENT_SOURCES),
});

/** FR-FEA-3 */
export class CreateFeatureDto extends createZodDto(
  z.strictObject({
    ...fields,
    acceptance: acceptance.default([]),
    status: z.enum(FeatureStatus).default(FeatureStatus.REQUESTED),
    priority: z.enum(Priority).default(Priority.MEDIUM),
    requirementSources: requirementSources.default(DEFAULT_REQUIREMENT_SOURCES),
  }),
) {}

export class UpdateFeatureDto extends createZodDto(
  z.strictObject({
    ...fields,
    title: title.optional(),
    acceptance: acceptance.optional(),
    status: z.enum(FeatureStatus).optional(),
    priority: z.enum(Priority).optional(),
    requirementSources: requirementSources.optional(),
  }),
) {}

const featureSchema = z.object({
  id: z.uuid(),
  projectId: z.uuid(),
  num: z.int(),
  title: z.string(),
  description: z.string().nullable(),
  acceptance: z.array(z.string()),
  status: z.enum(FeatureStatus),
  priority: z.enum(Priority),
  /** Follows from where the requirements are: an email or a call means a client. */
  source: z.enum(FeatureSource),
  requirementSources: z.array(requirementSourceSchema),
  openQuestion: z.string().nullable(),
  owner: personRef.nullable(),
  /** For the card (FR-FEA-2). */
  tests: z.object({ total: z.int(), passed: z.int(), failed: z.int() }),
  openBugs: z.int(),
});

export class FeatureDto extends createZodDto(featureSchema) {}

/** FR-FEA-4 */
export class FeatureDetailDto extends createZodDto(
  featureSchema.extend({
    testCases: z.array(testCaseSchema),
    bugs: z.array(bugSchema),
  }),
) {}

export const FEATURE_INCLUDE = {
  owner: PERSON,
  tests: { select: { num: true, result: true }, orderBy: { num: 'asc' } },
  bugs: { select: { num: true, status: true }, orderBy: { num: 'asc' } },
  requirementSources: {
    select: { kind: true, reference: true },
    orderBy: { order: 'asc' },
  },
} satisfies Prisma.FeatureInclude;

export type FeatureRow = Prisma.FeatureGetPayload<{
  include: typeof FEATURE_INCLUDE;
}>;

export function toFeatureDto(feature: FeatureRow) {
  const count = (result: TestResult) =>
    feature.tests.filter((test) => test.result === result).length;
  return {
    id: feature.id,
    projectId: feature.projectId,
    num: feature.num,
    title: feature.title,
    description: feature.description,
    acceptance: feature.acceptance,
    status: feature.status,
    priority: feature.priority,
    source: feature.source,
    requirementSources: feature.requirementSources,
    openQuestion: feature.openQuestion,
    owner: feature.owner,
    tests: {
      total: feature.tests.length,
      passed: count(TestResult.PASS),
      failed: count(TestResult.FAIL),
    },
    openBugs: feature.bugs.filter((bug) => bug.status !== BugStatus.VERIFIED)
      .length,
  };
}
