import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../../../audit/v1/services/audit.service';
import { PROJECT_NOT_FOUND } from '../../../common/utils/project-scope';
import { FeatureService } from '../../../feature/v1/services/feature.service';
import { User } from '../../../generated/prisma/client';
import {
  BugStatus,
  Department,
  ReviewStatus,
  TestResult,
  WorkType,
} from '../../../generated/prisma/enums';
import { PrismaService } from '../../../prisma/prisma.service';
import { CreateProjectDto, UpdateProjectDto } from '../dtos/project.dto';

/** Requirements §3.1. */
export const DEFAULT_WORK_TYPE: Record<
  Exclude<Department, 'LEADERSHIP'>,
  WorkType
> = {
  ENGINEERING: WorkType.CODE,
  DESIGN: WorkType.DESIGN,
  OPERATIONS: WorkType.CLIENT_EMAILS,
  ACCOUNTING: WorkType.ACCOUNTING_REPORTS,
};

/** The code under test can be large, and lists and badges never need it. */
const WITHOUT_CODE = { codeUnderTest: true, repoUrl: true } as const;

@Injectable()
export class ProjectService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly features: FeatureService,
  ) {}

  list(department?: Department) {
    return this.prisma.project.findMany({
      where: { department },
      orderBy: [{ name: 'asc' }, { createdAt: 'asc' }],
      omit: WITHOUT_CODE,
    });
  }

  async detail(id: string) {
    const project = await this.prisma.project.findUnique({
      where: { id },
      omit: WITHOUT_CODE,
      include: {
        _count: {
          select: {
            sources: true,
            features: true,
            tests: { where: { result: TestResult.FAIL } },
            bugs: { where: { status: { not: BugStatus.VERIFIED } } },
            reviews: { where: { status: ReviewStatus.IN_REVIEW } },
          },
        },
      },
    });
    if (!project) throw new NotFoundException(PROJECT_NOT_FOUND);

    const { _count, ...rest } = project;
    return {
      project: rest,
      counts: {
        sources: _count.sources,
        features: _count.features,
        failingTests: _count.tests,
        openBugs: _count.bugs,
        waitingReviews: _count.reviews,
      },
    };
  }

  create({ features, ...input }: CreateProjectDto, actor: User) {
    return this.prisma.$transaction(async (tx) => {
      const project = await tx.project.create({
        data: {
          ...input,
          workType: input.workType ?? DEFAULT_WORK_TYPE[input.department],
        },
        omit: WITHOUT_CODE,
      });
      // One after the other, so they are numbered in the order they were typed.
      for (const feature of features) {
        await this.features.insert(tx, project.id, feature, actor);
      }
      await this.audit.record(
        {
          userId: actor.id,
          action: 'project.create',
          entity: 'Project',
          entityId: project.id,
        },
        tx,
      );
      return project;
    });
  }

  update(id: string, input: UpdateProjectDto, actor: User) {
    return this.prisma.$transaction(async (tx) => {
      const exists = await tx.project.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!exists) throw new NotFoundException(PROJECT_NOT_FOUND);

      const project = await tx.project.update({
        where: { id },
        data: input,
        omit: WITHOUT_CODE,
      });
      await this.audit.record(
        {
          userId: actor.id,
          action: 'project.update',
          entity: 'Project',
          entityId: id,
          data: { fields: Object.keys(input) },
        },
        tx,
      );
      return project;
    });
  }
}
