import { ConfigModuleOptions } from '@nestjs/config';
import { z } from 'zod';
import { EVK, NODE_ENV } from './__helpers__';

/** A blank value in .env counts as "not set". */
const optional = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().optional(),
);

/**
 * Every variable the API reads. A missing or malformed required value fails
 * the boot with a message naming the variable, instead of failing later on
 * the first request that needs it.
 */
const envObject = z.object({
  [EVK.NODE_ENV]: z.enum(NODE_ENV).default(NODE_ENV.DEV),
  [EVK.PORT]: z.coerce.number().int().positive().default(4000),
  [EVK.APP_URL]: z.url(),
  [EVK.API_URL]: z.url(),
  // Only used on staging, where /docs sits behind basic auth.
  [EVK.SWAGGER_USER]: optional,
  [EVK.SWAGGER_PASSWORD]: optional,
  // Blank turns error reporting off.
  [EVK.SENTRY_DSN]: optional,

  [EVK.DATABASE_URL]: z.string().min(1),
  [EVK.REDIS_URL]: z.string().min(1),
  [EVK.S3_ENDPOINT]: optional,
  [EVK.S3_BUCKET]: optional,
  [EVK.S3_ACCESS_KEY]: optional,
  [EVK.S3_SECRET_KEY]: optional,

  // Shared with the web app, which signs the short-lived tokens this API verifies.
  [EVK.AUTH_SECRET]: z.string().min(1),
  [EVK.ALLOWED_EMAIL_DOMAIN]: z
    .string()
    .min(1)
    .toLowerCase()
    .default('growrwanda.com'),

  // Optional until the AI features ship (phase 5).
  [EVK.ANTHROPIC_API_KEY]: optional,
  [EVK.ANTHROPIC_MODEL]: z.string().min(1).default('claude-sonnet-5-5'),
  [EVK.AI_MAX_SOURCE_CHARS]: z.coerce.number().int().positive().default(120000),
  [EVK.AI_MAX_CODE_CHARS]: z.coerce.number().int().positive().default(40000),
  [EVK.AI_THROTTLE_LIMIT]: z.coerce.number().int().positive().default(20),

  [EVK.RUNNER_IMAGE]: z.string().min(1).default('node:22-alpine'),
  [EVK.RUNNER_TIMEOUT_MS]: z.coerce.number().int().positive().default(5000),
  [EVK.RUNNER_MEMORY]: z.string().min(1).default('256m'),
  [EVK.RUNNER_CPUS]: z.coerce.number().positive().default(0.5),
});

/** Development and tests may use a throwaway secret; real deployments can't. */
const MIN_SECRET_LENGTH = 32;

export const envSchema = envObject.superRefine((env, ctx) => {
  const deployed =
    env.NODE_ENV === NODE_ENV.PROD || env.NODE_ENV === NODE_ENV.STAGE;
  const weak =
    env.AUTH_SECRET.length < MIN_SECRET_LENGTH ||
    env.AUTH_SECRET.startsWith('dev-only');
  if (deployed && weak) {
    ctx.addIssue({
      code: 'custom',
      path: [EVK.AUTH_SECRET],
      message: `needs a real secret of at least ${MIN_SECRET_LENGTH} characters. Generate one: openssl rand -base64 32`,
    });
  }
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `  ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(
      `Environment variables are missing or invalid. Check .env against .env.example:\n${problems}`,
    );
  }
  return parsed.data;
}

export const configModuleOptions: ConfigModuleOptions = {
  isGlobal: true,
  validate: validateEnv,
};
