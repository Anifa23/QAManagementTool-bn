import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { ZodSerializerInterceptor, ZodValidationPipe } from 'nestjs-zod';

import { configModuleOptions } from './app.module.config';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { AccessTokenGuard } from './auth/guards/access-token.guard';
import { RolesGuard } from './auth/guards/roles.guard';
import { UserThrottlerGuard } from './auth/guards/user-throttler.guard';
import { BugModule } from './bug/bug.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { FeatureModule } from './feature/feature.module';
import { HealthModule } from './health/health.module';
import { LoggingModule } from './logging/logging.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProjectModule } from './project/project.module';
import { TestCaseModule } from './test-case/test-case.module';
import { UserModule } from './user/user.module';

@Module({
  imports: [
    ConfigModule.forRoot(configModuleOptions),
    LoggingModule,
    // A general ceiling per person. AI endpoints get their own tighter limit
    // (NFR-SEC-7) when the AiModule lands.
    ThrottlerModule.forRoot({
      throttlers: [{ name: 'default', ttl: 60_000, limit: 300 }],
      errorMessage: (_context, { timeToBlockExpire }) => {
        const minutes = Math.max(1, Math.ceil(timeToBlockExpire / 60));
        return `Too many tries. Wait ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}, then try again.`;
      },
    }),
    PrismaModule,
    AuditModule,
    AuthModule,
    HealthModule,
    UserModule,
    ProjectModule,
    FeatureModule,
    TestCaseModule,
    BugModule,
  ],
  providers: [
    // Guards run in this order: who is it, are they asking too often, may they.
    { provide: APP_GUARD, useClass: AccessTokenGuard },
    { provide: APP_GUARD, useClass: UserThrottlerGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    // DTOs are Zod schemas (createZodDto), validated on the way in and out.
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_INTERCEPTOR, useClass: ZodSerializerInterceptor },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule {}
