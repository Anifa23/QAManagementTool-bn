import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';

export interface AuditEntry {
  userId: string | null;
  /** `entity.verb`, for example "bug.verify". */
  action: string;
  entity: string;
  entityId: string;
  /** What changed. Never client content, tokens or other secrets. */
  data?: Prisma.InputJsonValue;
}

/** The audit log (NFR-SEC-6). */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** Pass the transaction, so the change and its record are saved together. */
  async record(
    entry: AuditEntry,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await db.auditLog.create({ data: entry });
  }
}
