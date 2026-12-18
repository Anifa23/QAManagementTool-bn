import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../../../audit/v1/services/audit.service';
import { assertLinks, lockProject } from '../../../common/utils/project-scope';
import { Bug, Prisma, User } from '../../../generated/prisma/client';
import {
  BugStatus,
  FoundBy,
  TestKind,
  TestOrigin,
  TestResult,
  WorkType,
} from '../../../generated/prisma/enums';
import { PrismaService } from '../../../prisma/prisma.service';
import { TestCaseService } from '../../../test-case/v1/services/test-case.service';
import {
  BUG_INCLUDE,
  BugRow,
  CreateBugDto,
  ListBugsDto,
  UpdateBugDto,
} from '../dtos/bug.dto';
import {
  automatedTestProblem,
  BugAction,
  clientCorrectionLine,
  stepProblem,
  verifierProblem,
} from './bug-rules';

export const BUG_NOT_FOUND =
  "We couldn't find that bug. It may have been deleted.";

const FILTERS: Record<ListBugsDto['filter'], Prisma.BugWhereInput> = {
  open: { status: { not: BugStatus.VERIFIED } },
  client: { foundBy: FoundBy.CLIENT },
  all: {},
};

@Injectable()
export class BugService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly tests: TestCaseService,
  ) {}

  list(projectId: string, filter: ListBugsDto['filter']): Promise<BugRow[]> {
    return this.prisma.bug.findMany({
      where: { projectId, ...FILTERS[filter] },
      include: BUG_INCLUDE,
      orderBy: { num: 'desc' },
    });
  }

  async detail(id: string): Promise<BugRow> {
    const bug = await this.prisma.bug.findUnique({
      where: { id },
      include: BUG_INCLUDE,
    });
    if (!bug) throw new NotFoundException(BUG_NOT_FOUND);
    return bug;
  }

  create(projectId: string, input: CreateBugDto, actor: User): Promise<BugRow> {
    return this.prisma.$transaction(async (tx) => {
      const project = await lockProject(tx, projectId);
      const { regressionTest, standardLine, ...data } = input;
      const regressionTestId = await this.resolveCheck(tx, projectId, {
        foundBy: input.foundBy,
        featureId: input.featureId,
        linkedId: input.regressionTestId,
        newTest: regressionTest,
        standardLine,
      });
      await this.checkLinks(tx, projectId, input);

      const { _max } = await tx.bug.aggregate({
        where: { projectId },
        _max: { num: true },
      });
      const bug = await tx.bug.create({
        data: {
          ...data,
          projectId,
          regressionTestId,
          reporterId: actor.id,
          num: (_max.num ?? 0) + 1,
        },
        include: BUG_INCLUDE,
      });
      if (standardLine) {
        await this.addToStandard(tx, project.workType, standardLine, actor);
      }
      return bug;
    });
  }

  update(id: string, input: UpdateBugDto, actor: User): Promise<BugRow> {
    return this.prisma.$transaction(async (tx) => {
      const { projectId } = await this.find(tx, id);
      // Project first, then bug: the same order everywhere, so nothing deadlocks.
      const project = await lockProject(tx, projectId);
      const bug = await this.lock(tx, id);

      const { regressionTest, standardLine, ...data } = input;
      const regressionTestId = await this.resolveCheck(tx, projectId, {
        foundBy: input.foundBy ?? bug.foundBy,
        featureId:
          input.featureId === undefined ? bug.featureId : input.featureId,
        linkedId:
          input.regressionTestId === undefined
            ? bug.regressionTestId
            : input.regressionTestId,
        newTest: regressionTest,
        standardLine,
      });
      // Someone who has left can stay the assignee, but can't be made one.
      const { assigneeId, ...links } = input;
      await this.checkLinks(tx, projectId, {
        ...links,
        assigneeId: assigneeId === bug.assigneeId ? undefined : assigneeId,
      });

      const updated = await tx.bug.update({
        where: { id },
        data: { ...data, regressionTestId },
        include: BUG_INCLUDE,
      });
      if (standardLine) {
        await this.addToStandard(tx, project.workType, standardLine, actor);
      }
      return updated;
    });
  }

  async remove(id: string, actor: User): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const bug = await this.lock(tx, id);
      await tx.bug.delete({ where: { id } });
      await this.log(tx, 'bug.delete', bug, actor);
    });
  }

  start(id: string, actor: User): Promise<BugRow> {
    return this.step(id, 'start', actor, (bug) => ({
      status: BugStatus.FIXING,
      assigneeId: bug.assigneeId ?? actor.id,
    }));
  }

  markFixed(id: string, actor: User): Promise<BugRow> {
    return this.step(id, 'fixed', actor, () => ({
      status: BugStatus.FIXED,
      fixedById: actor.id,
      fixedAt: new Date(),
    }));
  }

  /** BR-BUG-6 */
  reopen(id: string, actor: User): Promise<BugRow> {
    return this.step(id, 'reopen', actor, () => ({
      status: BugStatus.OPEN,
      fixedById: null,
      fixedAt: null,
    }));
  }

  verify(id: string, actor: User): Promise<BugRow> {
    return this.step(id, 'verify', actor, async (bug, tx) => {
      const own = verifierProblem(bug, actor.id);
      if (own) throw new ForbiddenException(own);

      const linked = [bug.testId, bug.regressionTestId].filter((x) => !!x);
      const tests = await tx.testCase.findMany({
        where: { id: { in: linked as string[] } },
        orderBy: { num: 'asc' },
      });
      // Check them all before recording anything.
      for (const test of tests) {
        if (test.kind !== TestKind.AUTOMATED) continue;
        const problem = automatedTestProblem(bug, test);
        if (problem) throw new ConflictException(problem);
      }
      // BR-BUG-3: verifying is also a Pass on the manual or AI test behind it.
      for (const test of tests) {
        if (test.kind === TestKind.AUTOMATED) continue;
        await this.tests.record(tx, test.id, {
          result: TestResult.PASS,
          byUserId: actor.id,
        });
      }
      return {
        status: BugStatus.VERIFIED,
        verifiedById: actor.id,
        verifiedAt: new Date(),
      };
    });
  }

  /** One step of the workflow: lock, check the order, change, and log it. */
  private step(
    id: string,
    action: BugAction,
    actor: User,
    change: (
      bug: Bug,
      tx: Prisma.TransactionClient,
    ) =>
      Prisma.BugUncheckedUpdateInput | Promise<Prisma.BugUncheckedUpdateInput>,
  ): Promise<BugRow> {
    return this.prisma.$transaction(async (tx) => {
      const bug = await this.lock(tx, id);
      const problem = stepProblem(bug, action);
      if (problem) throw new ConflictException(problem);

      const data = await change(bug, tx);
      const updated = await tx.bug.update({
        where: { id },
        data,
        include: BUG_INCLUDE,
      });
      await this.log(tx, `bug.${action}`, bug, actor);
      return updated;
    });
  }

  /**
   * BR-BUG-4: a client-found bug can't be saved without a regression test.
   * Returns the id to link: an existing test, or the one it has just added.
   */
  private async resolveCheck(
    tx: Prisma.TransactionClient,
    projectId: string,
    bug: {
      foundBy: FoundBy;
      featureId?: string | null;
      linkedId?: string | null;
      newTest?: CreateBugDto['regressionTest'];
      standardLine?: string | null;
    },
  ): Promise<string | null> {
    if (bug.foundBy !== FoundBy.CLIENT) {
      if (bug.newTest || bug.standardLine) {
        throw new BadRequestException(
          'Only a bug found by a client adds a regression test and a standard line.',
        );
      }
      return bug.linkedId ?? null;
    }
    if (bug.newTest) {
      const test = await this.tests.insert(
        tx,
        projectId,
        { ...bug.newTest, featureId: bug.featureId },
        TestOrigin.CLIENT_CORRECTION,
      );
      return test.id;
    }
    if (bug.linkedId) return bug.linkedId;
    throw new BadRequestException(
      'A client found this bug, so it needs a check that stops it happening again. Link a test case or add a new one.',
    );
  }

  private checkLinks(
    tx: Prisma.TransactionClient,
    projectId: string,
    input: UpdateBugDto,
  ) {
    return assertLinks(tx, projectId, {
      featureId: input.featureId,
      testIds: [input.testId, input.regressionTestId],
      personId: input.assigneeId,
    });
  }

  /** BR-BUG-5 */
  private async addToStandard(
    tx: Prisma.TransactionClient,
    workType: WorkType,
    line: string,
    actor: User,
  ) {
    const text = clientCorrectionLine(line, new Date());
    await tx.standard.upsert({
      where: { workType },
      // `push` adds in the database, so two corrections at once both survive.
      update: { lines: { push: text }, updatedById: actor.id },
      create: { workType, lines: [text], updatedById: actor.id },
    });
    await this.audit.record(
      {
        userId: actor.id,
        action: 'standard.client_correction',
        entity: 'Standard',
        entityId: workType,
      },
      tx,
    );
  }

  private log(
    tx: Prisma.TransactionClient,
    action: string,
    bug: Bug,
    actor: User,
  ) {
    return this.audit.record(
      {
        userId: actor.id,
        action,
        entity: 'Bug',
        entityId: bug.id,
        data: { num: bug.num, projectId: bug.projectId },
      },
      tx,
    );
  }

  private async find(tx: Prisma.TransactionClient, id: string): Promise<Bug> {
    const bug = await tx.bug.findUnique({ where: { id } });
    if (!bug) throw new NotFoundException(BUG_NOT_FOUND);
    return bug;
  }

  private async lock(tx: Prisma.TransactionClient, id: string): Promise<Bug> {
    await tx.$queryRaw`SELECT id FROM "Bug" WHERE id = ${id} FOR UPDATE`;
    return this.find(tx, id);
  }
}
