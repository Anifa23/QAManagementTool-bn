import { z } from 'zod';

/** Required one-line text. */
export const line = (missing: string, max = 200) =>
  z.string().trim().min(1, missing).max(max, `Use ${max} characters or fewer.`);

/** Optional text. Left out means "don't change"; blank or null clears it. */
export const optionalText = (max = 20_000) =>
  z
    .string()
    .trim()
    .max(max, `Use ${max.toLocaleString('en-US')} characters or fewer.`)
    .nullish()
    .transform((value) => (value === undefined ? undefined : value || null));

/** An optional link to another record. Null removes the link. */
export const optionalId = z.uuid().nullish();

export const personRef = z.object({ id: z.uuid(), name: z.string() });

export const PERSON = { select: { id: true, name: true } } as const;

export const iso = (date: Date | null) => date?.toISOString() ?? null;
