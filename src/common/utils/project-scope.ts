import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { WorkType } from '../../generated/prisma/enums';

export const PROJECT_NOT_FOUND =
  "We couldn't find that project. The link may be old or incomplete.";

/**
 * Locks a project until the transaction ends, so that two people adding items
 * at once can't both be given the same F-, T- or B- number.
 */
export async function lockProject(
  tx: Prisma.TransactionClient,
  projectId: string,
): Promise<{ id: string; workType: WorkType }> {
  const [project] = await tx.$queryRaw<{ id: string; workType: WorkType }[]>`
    SELECT id, "workType" FROM "Project" WHERE id = ${projectId} FOR NO KEY UPDATE`;
  if (!project) throw new NotFoundException(PROJECT_NOT_FOUND);
  return project;
}

/** Links must stay inside the project, and people must still be on the team. */
export async function assertLinks(
  tx: Prisma.TransactionClient,
  projectId: string,
  links: {
    featureId?: string | null;
    testIds?: (string | null | undefined)[];
    personId?: string | null;
  },
): Promise<void> {
  if (links.featureId) {
    const where = { id: links.featureId, projectId };
    if (!(await tx.feature.count({ where }))) {
      throw new BadRequestException(
        "That feature isn't in this project. Choose another one.",
      );
    }
  }
  const testIds = [...new Set(links.testIds?.filter((id) => !!id))] as string[];
  if (testIds.length) {
    const where = { id: { in: testIds }, projectId };
    if ((await tx.testCase.count({ where })) !== testIds.length) {
      throw new BadRequestException(
        "That test case isn't in this project. Choose another one.",
      );
    }
  }
  if (links.personId) {
    const where = { id: links.personId, active: true };
    if (!(await tx.user.count({ where }))) {
      throw new BadRequestException(
        "That person isn't on the team any more. Choose someone else.",
      );
    }
  }
}
