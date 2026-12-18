import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../../../audit/v1/services/audit.service';
import { PERSON } from '../../../common/dtos/fields';
import { assertLinks, lockProject } from '../../../common/utils/project-scope';
import { Prisma, User } from '../../../generated/prisma/client';
import {
  FoundBy,
  TestOrigin,
  TestResult,
} from '../../../generated/prisma/enums';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  CreateTestCaseDto,
  hasScript,
  ListTestCasesDto,
  TEST_CASE_INCLUDE,
  TestCaseRow,
  UpdateTestCaseDto,
} from '../dtos/test-case.dto';
import { bugDraftFor } from './bug-draft';

export const TEST_NOT_FOUND =
  "We couldn't find that test case. It may have been deleted.";

/** How many past runs the history shows (FR-TST-8). */
const RUNS_SHOWN = 10;

@Injectable()
export class TestCaseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(projectId: string, filter: ListTestCasesDto): Promise<TestCaseRow[]> {
    return this.prisma.testCase.findMany({
      where: { projectId, result: filter.result, kind: filter.kind },
      include: TEST_CASE_INCLUDE,
      orderBy: { num: 'asc' },
    });
  }

  async detail(id: string) {
    const test = await this.prisma.testCase.findUnique({
      where: { id },
      include: {
        ...TEST_CASE_INCLUDE,
        runs: {
          include: { byUser: PERSON },
          orderBy: { createdAt: 'desc' },
          take: RUNS_SHOWN,
        },
      },
    });
    if (!test) throw new NotFoundException(TEST_NOT_FOUND);
    return test;
  }

  create(projectId: string, input: CreateTestCaseDto): Promise<TestCaseRow> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId);
      await assertLinks(tx, projectId, { featureId: input.featureId });
      return this.insert(tx, projectId, input, TestOrigin.MANUAL);
    });
  }

  /** Adds a test. The caller must already hold the project lock. */
  async insert(
    tx: Prisma.TransactionClient,
    projectId: string,
    input: CreateTestCaseDto,
    origin: TestOrigin,
  ): Promise<TestCaseRow> {
    const { _max } = await tx.testCase.aggregate({
      where: { projectId },
      _max: { num: true },
    });
    return tx.testCase.create({
      data: { ...input, projectId, origin, num: (_max.num ?? 0) + 1 },
      include: TEST_CASE_INCLUDE,
    });
  }

  update(id: string, input: UpdateTestCaseDto): Promise<TestCaseRow> {
    return this.prisma.$transaction(async (tx) => {
      const test = await this.lock(tx, id);
      await assertLinks(tx, test.projectId, { featureId: input.featureId });
      return tx.testCase.update({
        where: { id },
        data: input,
        include: TEST_CASE_INCLUDE,
      });
    });
  }

  async remove(id: string, actor: User): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const test = await this.lock(tx, id);
      // BR-BUG-4: deleting it would leave a client-found bug without its check.
      const guarded = await tx.bug.findFirst({
        where: { regressionTestId: id, foundBy: FoundBy.CLIENT },
        select: { num: true },
      });
      if (guarded) {
        throw new ConflictException(
          `T-${test.num} is the check for B-${guarded.num}, which a client found. Link another test case to B-${guarded.num} before deleting this one.`,
        );
      }
      await tx.testCase.delete({ where: { id } });
      await this.audit.record(
        {
          userId: actor.id,
          action: 'test.delete',
          entity: 'TestCase',
          entityId: id,
          data: { num: test.num, projectId: test.projectId },
        },
        tx,
      );
    });
  }

  /** A person records a result. A Fail comes back with a bug to log (BR-TST-2). */
  recordByHand(id: string, result: TestResult, actor: User) {
    return this.prisma.$transaction(async (tx) => {
      const test = await this.lock(tx, id);
      if (hasScript(test)) {
        throw new ConflictException(
          `T-${test.num} has a script, so its result comes from running it.`,
        );
      }
      const updated = await this.record(tx, id, {
        result,
        byUserId: actor.id,
      });
      return {
        test: updated,
        bugDraft: result === TestResult.FAIL ? bugDraftFor(updated) : null,
      };
    });
  }

  /** BR-TST-1: every run adds to the history and updates the test's latest result. */
  async record(
    tx: Prisma.TransactionClient,
    testId: string,
    run: { result: TestResult; byUserId: string },
  ): Promise<TestCaseRow> {
    const { createdAt } = await tx.testRun.create({ data: { testId, ...run } });
    return tx.testCase.update({
      where: { id: testId },
      data: {
        result: run.result,
        runById: run.byUserId,
        runAt: createdAt,
        lastError: null,
        lastLogs: [],
      },
      include: TEST_CASE_INCLUDE,
    });
  }

  private async lock(tx: Prisma.TransactionClient, id: string) {
    await tx.$queryRaw`SELECT id FROM "TestCase" WHERE id = ${id} FOR UPDATE`;
    const test = await tx.testCase.findUnique({ where: { id } });
    if (!test) throw new NotFoundException(TEST_NOT_FOUND);
    return test;
  }
}
