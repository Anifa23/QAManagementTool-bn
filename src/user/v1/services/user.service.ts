import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EVK } from '../../../__helpers__';
import { AuditService } from '../../../audit/v1/services/audit.service';
import { isAllowedEmail } from '../../../auth/email-domain';
import { isUniqueViolation } from '../../../common/utils/prisma-errors';
import { Prisma, User } from '../../../generated/prisma/client';
import { ReviewStatus, StageStatus } from '../../../generated/prisma/enums';
import { PrismaService } from '../../../prisma/prisma.service';
import { CreateUserDto, UpdateUserDto } from '../dtos/user.dto';
import { removalProblem, roleChangeProblem } from './team-rules';

export const USER_NOT_FOUND =
  "We couldn't find that person. They may have been removed from the team.";
const DUPLICATE =
  'Someone on the team already has that name or email. Both must be unique.';

@Injectable()
export class UserService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {}

  /** The active team, by name. */
  list(): Promise<User[]> {
    return this.prisma.user.findMany({
      where: { active: true },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * Adds a person. Someone who was removed earlier is brought back with the
   * new details, so their history stays attached to them.
   */
  async create(input: CreateUserDto, actor: User): Promise<User> {
    this.assertAllowedEmail(input.email);
    return this.write(async (tx) => {
      const previous = await tx.user.findUnique({
        where: { email: input.email },
      });
      if (previous?.active) throw new ConflictException(DUPLICATE);
      await this.assertNameIsFree(tx, input.name, previous?.id);

      const user = previous
        ? await tx.user.update({
            where: { id: previous.id },
            data: { ...input, active: true },
          })
        : await tx.user.create({ data: { ...input } });
      await this.audit.record(
        {
          userId: actor.id,
          action: previous ? 'user.restore' : 'user.create',
          entity: 'User',
          entityId: user.id,
          data: {
            department: user.department,
            reviewLevel: user.reviewLevel,
            role: user.role,
          },
        },
        tx,
      );
      return user;
    });
  }

  async update(id: string, input: UpdateUserDto, actor: User): Promise<User> {
    if (input.email) this.assertAllowedEmail(input.email);
    return this.write(async (tx) => {
      const team = await this.lockActiveTeam(tx);
      const user = team.find((person) => person.id === id);
      if (!user) throw new NotFoundException(USER_NOT_FOUND);

      const problem = roleChangeProblem(team, user, input.role);
      if (problem) throw new ConflictException(problem);
      if (input.name) await this.assertNameIsFree(tx, input.name, id);

      const updated = await tx.user.update({ where: { id }, data: input });
      await this.audit.record(
        {
          userId: actor.id,
          action: 'user.update',
          entity: 'User',
          entityId: id,
          data: changes(user, updated, Object.keys(input) as (keyof User)[]),
        },
        tx,
      );
      return updated;
    });
  }

  /** BR-TEAM-1 and BR-TEAM-2: deactivates the person and keeps their history. */
  async remove(id: string, actor: User): Promise<void> {
    await this.write(async (tx) => {
      const team = await this.lockActiveTeam(tx);
      const user = team.find((person) => person.id === id);
      if (!user) throw new NotFoundException(USER_NOT_FOUND);

      const problem = removalProblem(team, user);
      if (problem) throw new ConflictException(problem);

      // TODO(BR-TEAM-2, phase 2): reassign these with the automatic reviewer
      // choice (BR-REV-4). Until that exists, refuse, so that a review can't
      // end up waiting on someone who has left.
      const openStages = await tx.reviewStage.count({
        where: {
          reviewerId: id,
          status: { in: [StageStatus.WAITING, StageStatus.CHANGES] },
          review: { status: { not: ReviewStatus.APPROVED } },
        },
      });
      if (openStages > 0) {
        throw new ConflictException(
          `${user.name} still has ${openStages} open ${openStages === 1 ? 'review' : 'reviews'}. Reassign them first, then remove ${user.name}.`,
        );
      }

      await tx.user.update({ where: { id }, data: { active: false } });
      // If they come back later, they start with a new password.
      await tx.password.deleteMany({ where: { userId: id } });
      await this.audit.record(
        {
          userId: actor.id,
          action: 'user.remove',
          entity: 'User',
          entityId: id,
        },
        tx,
      );
    });
  }

  /**
   * Locks the active team until the transaction ends. Without it, two admins
   * removing people at the same moment could both pass the team-size check.
   */
  private async lockActiveTeam(tx: Prisma.TransactionClient): Promise<User[]> {
    await tx.$queryRaw`SELECT id FROM "User" WHERE active ORDER BY id FOR UPDATE`;
    return tx.user.findMany({ where: { active: true } });
  }

  /** The database compares names exactly; people don't, so check without case. */
  private async assertNameIsFree(
    tx: Prisma.TransactionClient,
    name: string,
    exceptId?: string,
  ) {
    const taken = await tx.user.findFirst({
      where: {
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
    });
    if (!taken) return;
    throw new ConflictException(
      taken.active
        ? DUPLICATE
        : `${taken.name} was on the team before. Add them with their old email to bring them back, or use a different name.`,
    );
  }

  private assertAllowedEmail(email: string) {
    const domain = this.config.getOrThrow<string>(EVK.ALLOWED_EMAIL_DOMAIN);
    if (!isAllowedEmail(email, domain)) {
      throw new BadRequestException(
        `Use an @${domain} email. Other accounts can't sign in.`,
      );
    }
  }

  private async write<T>(
    work: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(work);
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException(DUPLICATE);
      throw error;
    }
  }
}

/** What changed, for the audit log: `{ role: { from: "MEMBER", to: "ADMIN" } }`. */
function changes(before: User, after: User, keys: (keyof User)[]) {
  const changed = keys.filter((key) => before[key] !== after[key]);
  return Object.fromEntries(
    changed.map((key) => [
      key,
      { from: String(before[key]), to: String(after[key]) },
    ]),
  );
}
