import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { Project } from '../../../generated/prisma/client';
import { newProjectFeature } from '../../../feature/v1/dtos/feature.dto';
import { Department, WorkType } from '../../../generated/prisma/enums';

/** Leadership has reviewers only, so it can't own a project (requirements §3.1). */
export const projectDepartment = z
  .enum(Department)
  .exclude(
    ['LEADERSHIP'],
    'Choose Engineering, Design, Operations or Accounting.',
  );

const name = z.string().trim().min(1, 'Enter a project name.').max(120);
const client = z.string().trim().min(1, 'Enter a client.').max(120);
/** A client address or a Gmail label. Blank means "not set". */
const inbox = z
  .string()
  .trim()
  .max(254)
  .nullish()
  .transform((value) => (value === undefined ? undefined : value || null));

/** FR-PRJ-1 */
export class CreateProjectDto extends createZodDto(
  z.strictObject({
    name,
    client,
    department: projectDepartment,
    /** Left out, it follows the department (FR-PRJ-2). */
    workType: z.enum(WorkType).optional(),
    inbox,
    /** The first features, saved together with the project or not at all. */
    features: z
      .array(newProjectFeature)
      .max(20, 'Add up to 20 features here. You can add more afterwards.')
      .default([]),
  }),
) {}

export class UpdateProjectDto extends createZodDto(
  z.strictObject({
    name: name.optional(),
    client: client.optional(),
    department: projectDepartment.optional(),
    workType: z.enum(WorkType).optional(),
    inbox,
  }),
) {}

export class ListProjectsDto extends createZodDto(
  z.object({ department: projectDepartment.optional() }),
) {}

const projectSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  client: z.string(),
  department: z.enum(Department),
  workType: z.enum(WorkType),
  inbox: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export class ProjectDto extends createZodDto(projectSchema) {}

/** The sidebar badges (FR-NAV-3). */
export class ProjectDetailDto extends createZodDto(
  projectSchema.extend({
    counts: z.object({
      sources: z.int(),
      features: z.int(),
      failingTests: z.int(),
      openBugs: z.int(),
      waitingReviews: z.int(),
    }),
  }),
) {}

export function toProjectDto(
  project: Omit<Project, 'codeUnderTest' | 'repoUrl'>,
) {
  return {
    id: project.id,
    name: project.name,
    client: project.client,
    department: project.department,
    workType: project.workType,
    inbox: project.inbox,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  };
}
