import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { EVK } from '../../../__helpers__';
import { PrismaService } from '../../../prisma/prisma.service';

export type CheckStatus = 'up' | 'down';

export interface HealthReport {
  status: 'ok' | 'error';
  checks: { database: CheckStatus; redis: CheckStatus };
}

const CHECK_TIMEOUT_MS = 2000;

function withTimeout<T>(work: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('Health check timed out')),
      CHECK_TIMEOUT_MS,
    );
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** Checks the things the API can't work without (NFR-OPS-2). */
@Injectable()
export class HealthService implements OnModuleDestroy {
  private redis?: Redis;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async check(): Promise<HealthReport> {
    const [database, redis] = await Promise.all([
      this.probe(() => this.prisma.$queryRaw`SELECT 1`),
      this.probe(() => this.redisClient().ping()),
    ]);
    const status = database === 'up' && redis === 'up' ? 'ok' : 'error';
    return { status, checks: { database, redis } };
  }

  private async probe(work: () => Promise<unknown>): Promise<CheckStatus> {
    try {
      await withTimeout(work());
      return 'up';
    } catch {
      return 'down';
    }
  }

  private redisClient(): Redis {
    if (!this.redis) {
      // Connects on the first command. That command waits for the connection
      // (ioredis queues it), so the first check after a boot is accurate.
      this.redis = new Redis(this.config.getOrThrow<string>(EVK.REDIS_URL), {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
      });
      // Without a listener, a refused connection is an unhandled error event.
      this.redis.on('error', () => undefined);
    }
    return this.redis;
  }

  onModuleDestroy() {
    this.redis?.disconnect();
  }
}
