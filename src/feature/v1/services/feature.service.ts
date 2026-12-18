import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../../../audit/v1/services/audit.service';
import { BUG_INCLUDE } from '../../../bug/v1/dtos/bug.dto';
import { assertLinks, lockProject } from '../../../common/utils/project-scope';
import { Prisma, User } from '../../../generated/prisma/client';
import { FeatureStatus } from '../../../generated/prisma/enums';
import { PrismaService } from '../../../prisma/prisma.service';
import { TEST_CASE_INCLUDE } from '../../../test-case/v1/dtos/test-case.dto';
import {
  CreateFeatureDto,
  FEATURE_INCLUDE,
  FeatureRow,
  UpdateFeatureDto,
} from '../dtos/feature.dto';
import {
  featureSourceOf,
  RequirementSourceInput,
} from '../dtos/requirement-source';
import { doneProblem } from './done-rule';

/** The columns that follow from where a feature's requirements are. */
function sourceData(sources: RequirementSourceInput[]) {
  return {
    source: featureSourceOf(sources),
    requirementSources: {
      create: sources.map((source, order) => ({ ...source, order })),
    },
  };
}

export const FEATURE_NOT_FOUND =
  "We couldn't find that feature. It may have been deleted.";

@Injectable()
export class FeatureService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(projectId: string): Promise<FeatureRow[]> {
    return this.prisma.feature.findMany({
      where: { projectId },
      include: FEATURE_INCLUDE,
      orderBy: { num: 'asc' },
    });
  }

  async detail(id: string) {
    const feature = await this.prisma.feature.findUnique({
      where: { id },
      include: {
        owner: FEATURE_INCLUDE.owner,
        requirementSources: FEATURE_INCLUDE.requirementSources,
        tests: { include: TEST_CASE_INCLUDE, orderBy: { num: 'asc' } },
        bugs: { include: BUG_INCLUDE, orderBy: { num: 'desc' } },
      },
    });
    if (!feature) throw new NotFoundException(FEATURE_NOT_FOUND);
    return feature;
  }

  create(projectId: string, input: CreateFeatureDto): Promise<FeatureRow> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId);
      await assertLinks(tx, projectId, { personId: input.ownerId });
      if (input.status === FeatureStatus.DONE) {
        throw new ConflictException(doneProblem({ tests: [], bugs: [] }));
      }
      return this.insert(tx, projectId, input);
    });
  }

  /** Adds a feature. The caller must hold the project lock, or have just created the project. */
  async insert(
    tx: Prisma.TransactionClient,
    projectId: string,
    {
      requirementSources,
      ...input
    }: Pick<CreateFeatureDto, 'title' | 'requirementSources'> &
      Partial<CreateFeatureDto>,
  ): Promise<FeatureRow> {
    const { _max } = await tx.feature.aggregate({
      where: { projectId },
      _max: { num: true },
    });
    return tx.feature.create({
      data: {
        ...input,
        ...sourceData(requirementSources),
        projectId,
        num: (_max.num ?? 0) + 1,
      },
      include: FEATURE_INCLUDE,
    });
  }

  update(id: string, input: UpdateFeatureDto): Promise<FeatureRow> {
    return this.prisma.$transaction(async (tx) => {
      const feature = await tx.feature.findUnique({
        where: { id },
        include: FEATURE_INCLUDE,
      });
      if (!feature) throw new NotFoundException(FEATURE_NOT_FOUND);
      // Someone who has left can stay the owner, but can't be made the owner.
      if (input.ownerId !== feature.ownerId) {
        await assertLinks(tx, feature.projectId, { personId: input.ownerId });
      }
      // BR-FEA-1 guards the move to Done. Editing a feature that is already
      // Done stays possible, for example to fix a typo after a new bug.
      if (
        input.status === FeatureStatus.DONE &&
        feature.status !== FeatureStatus.DONE
      ) {
        const problem = doneProblem(feature);
        if (problem) throw new ConflictException(problem);
      }
      const { requirementSources, ...data } = input;
      // The list is replaced as a whole.
      if (requirementSources) {
        await tx.requirementSource.deleteMany({ where: { featureId: id } });
      }
      return tx.feature.update({
        where: { id },
        data: {
          ...data,
          ...(requirementSources && sourceData(requirementSources)),
        },
        include: FEATURE_INCLUDE,
      });
    });
  }

  /** FR-FEA-7: the database unlinks its tests and bugs, and keeps them. */
  async remove(id: string, actor: User): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const feature = await tx.feature.findUnique({ where: { id } });
      if (!feature) throw new NotFoundException(FEATURE_NOT_FOUND);
      await tx.feature.delete({ where: { id } });
      await this.audit.record(
        {
          userId: actor.id,
          action: 'feature.delete',
          entity: 'Feature',
          entityId: id,
          data: { num: feature.num, projectId: feature.projectId },
        },
        tx,
      );
    });
  }
}
