# Second Look API (QAManagementTool-bn)

The NestJS API for **Second Look**, Grow Rwanda's QA workspace. The web app is in `QAManagementTool-fn`.

What to build, and the rule IDs used in tickets and pull requests (`FR-…`, `BR-…`), are in the requirements document, *Second Look: QA Workspace, version 1.0*.

## Stack

NestJS 11 · TypeScript · PostgreSQL 16 with Prisma 7 · Zod (`nestjs-zod`) for DTOs · pino logs · Vitest and Supertest · pnpm.

Still to add, in the phase that needs them: BullMQ (test runner, phase 4), the Anthropic SDK (AI features, phase 5), S3 uploads (sources, phase 5).

## Prerequisites

- Node.js 22.12 or newer (`.nvmrc`), and pnpm 9+
- Docker and Docker Compose

## Getting started

```bash
pnpm install            # also generates the Prisma client
cp .env.example .env    # the defaults work with the Docker services below
pnpm infra:up           # Postgres 16, Redis 7 and S3-compatible storage
pnpm prisma:deploy      # create the tables
pnpm db:seed            # default standards and the initial team
pnpm start:dev          # http://localhost:4000
```

- Health check: <http://localhost:4000/health>
- API docs (development and staging only): <http://localhost:4000/docs>
- Everything else is under `/api/v1`.

## Scripts

| Command | What it does |
|---|---|
| `pnpm start:dev` | Run the API and restart on changes |
| `pnpm lint` / `pnpm typecheck` | ESLint with Prettier / TypeScript, no output |
| `pnpm test` | Unit tests (`src/**/*.spec.ts`) |
| `pnpm test:e2e` | API tests with Supertest (`test/**/*.e2e-spec.ts`). Needs Postgres and Redis. They create and empty their own database, `TEST_DATABASE_URL` |
| `pnpm build` | Compile to `dist/` |
| `pnpm prisma:migrate` | Create and apply a migration after changing `prisma/schema.prisma` |
| `pnpm prisma:deploy` | Apply existing migrations (CI, staging, production) |
| `pnpm prisma:check` | Fails if the database and `schema.prisma` differ, for example after a schema change without a migration |
| `pnpm db:seed` | Seed the default standards and, outside production, the initial team |
| `pnpm admin:add <email> "<name>"` | Make someone an admin from the command line, with a new password |
| `pnpm user:password <email>` | Give someone on the team a new password |
| `pnpm infra:up` / `pnpm infra:down` | Start or stop the local Docker services |

## Layout

```
prisma/
  schema.prisma          data model (requirements §5)
  migrations/            SQL migrations
  seed.ts, seed-data/    default standards and initial team
src/
  main.ts                starts the server
  app.module.ts          modules and the global pipe, filter, guard and interceptor
  app.module.config.ts   environment variables, checked with Zod at boot
  __bootstrap__/         prefix and versioning, CORS, Swagger
  __helpers__/           shared enums (EVK = environment variable keys)
  common/                the one error shape for every failure, shared pipes and helpers
  auth/                  token check, roles, sign-up and sign-in
  user/                  GET /me and the team (admins change it)
  project/               projects and their badge counts
  feature/               the features board, and the rule for Done
  test-case/             test cases, results and run history
  bug/                   bugs and their workflow
  audit/                 the audit log
  logging/               pino
  prisma/                PrismaService (global)
  health/                GET /health
  generated/prisma/      Prisma client (generated, not committed)
test/                    API tests
```

A feature module follows the same shape as `health/`:

```
src/<feature>/<feature>.module.ts
src/<feature>/v1/controllers/   routes only
src/<feature>/v1/services/      business rules
src/<feature>/v1/dtos/          Zod schemas, wrapped with createZodDto
```

## Sign-in and access

- Every route needs a token unless it is marked `@Public()`. Add `@Roles(SystemRole.ADMIN)` to limit a route to admins, and `@CurrentUser()` to get the signed-in person.
- Anyone with an email on `ALLOWED_EMAIL_DOMAIN` can create an account (`POST /auth/sign-up`), and `*` accepts any email address. They join as a member at peer level, and only an admin can change that.
- **Email addresses aren't confirmed yet**, because the API can't send email. Someone could sign up with an address that isn't theirs, and members see every project. Until that is built, run the app only where outsiders can't open it. For the same reason, sign-up always refuses an email that is already known, and `admin:add` always sets a new password.
- People sign in with email and password (`POST /auth/sign-in`). Only a salted scrypt hash is stored, in its own table, and each account gets 10 tries every 15 minutes. After that the web app signs the tokens. The contract is in `src/auth/auth.constants.ts`, and mirrored in the web app's `lib/api-token.ts`.
- Give someone a first password, or a new one if they forgot theirs, with `pnpm user:password <email>`. It is shown once. A new password ends every session that person has open.

## Conventions

- **Business rules live in services and are enforced here**, not only in the UI (NFR-SEC-2). Each rule in requirements §7 has at least one unit test named after its ID, for example `it('BR-BUG-1: the fixer cannot verify', …)`.
- **Read environment variables through `EVK` and `ConfigService`.** Add a new variable to `EVK`, to the schema in `app.module.config.ts` and to `.env.example`.
- **DTOs are Zod schemas.** Bad input is answered with a 400 that lists each field.
- **Errors say what happened and what to do next**, in plain words (NFR-UX-1). Throw Nest's HTTP exceptions with that message.
- **Money is whole RWF, stored as integers.** Never floating point (BR-MON-1).
- **Never log request bodies, tokens or client data** (NFR-SEC-4, NFR-SEC-5).
- Branches: `feat/FR-REV-4-reviewer-choice`, `fix/BR-BUG-1-fixer-verify`. Commits follow Conventional Commits.
- A pull request needs one reviewer who is not the author, and green CI.

## The first admin

Everyone who signs up is a member, so each new environment needs its first admin from the command line:

```bash
pnpm admin:add person@growrwanda.com "Their Name"
```

It prints a new password once, even if they had signed up already. If someone with that name is already on the team, they get this email and become an admin. That is also how to correct a seeded address: `prisma/seed-data/team.ts` guesses each email as `firstname@ALLOWED_EMAIL_DOMAIN`, and a wrong one is refused at sign-in.
