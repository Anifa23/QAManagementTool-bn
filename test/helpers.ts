import { JwtService } from '@nestjs/jwt';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { createCommonServerStart } from '../src/__bootstrap__';
import { AppModule } from '../src/app.module';
import { API_TOKEN } from '../src/auth/auth.constants';
import { Prisma } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';

export async function startApp() {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    bodyParser: false,
  });
  createCommonServerStart(app);
  await app.init();
  return { app, prisma: app.get(PrismaService) };
}

export async function emptyDatabase(prisma: PrismaService) {
  await prisma.$executeRaw`TRUNCATE "User", "Project", "Standard", "AuditLog" CASCADE`;
}

const TEST_SESSION_KEY = 'test-session';

/** A token as the web app would sign it. Override a part to test a bad one. */
export function tokenFor(
  email: string,
  overrides: {
    secret?: string;
    issuer?: string;
    audience?: string;
    expiresIn?: number;
    algorithm?: 'HS256' | 'HS512';
    sessionKey?: string;
  } = {},
) {
  const {
    secret = 'test-only-secret',
    sessionKey = TEST_SESSION_KEY,
    ...rest
  } = overrides;
  return new JwtService().sign(
    { email, sessionKey },
    {
      secret,
      algorithm: API_TOKEN.algorithm,
      issuer: API_TOKEN.issuer,
      audience: API_TOKEN.audience,
      expiresIn: 900,
      ...rest,
    },
  );
}

export const bearer = (email: string) =>
  ['Authorization', `Bearer ${tokenFor(email)}`] as const;

let count = 0;
export function person(
  overrides: Partial<Prisma.UserCreateInput> = {},
): Prisma.UserCreateInput {
  count += 1;
  return {
    name: `Person ${count}`,
    email: `person${count}@growrwanda.com`,
    jobTitle: 'Tester',
    department: 'ENGINEERING',
    // Not a real hash: nobody can sign in with it, but tokens from tokenFor() work.
    password: { create: { hash: 'none', sessionKey: TEST_SESSION_KEY } },
    ...overrides,
  };
}
