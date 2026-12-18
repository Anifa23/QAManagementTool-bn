import { z } from 'zod';
import {
  FeatureSource,
  RequirementSourceKind,
} from '../../../generated/prisma/enums';

/** Only web links. Others, such as `javascript:`, would run in the reader's browser. */
function isWebLink(value: string, host?: string): boolean {
  if (!URL.canParse(value)) return false;
  const { protocol, hostname } = new URL(value);
  return (
    (protocol === 'https:' || protocol === 'http:') &&
    (!host || hostname === host || hostname.endsWith(`.${host}`))
  );
}

/** What is wrong with a place to fetch requirements from, or null. */
export function referenceProblem(
  kind: RequirementSourceKind,
  reference: string | null,
): string | null {
  switch (kind) {
    case 'EMAIL':
      // An address or a Gmail label. Empty means the project inbox.
      return null;
    case 'RECORDING':
      return isWebLink(reference ?? '')
        ? null
        : 'Paste the link to the recording or its transcript.';
    case 'ASANA':
      return isWebLink(reference ?? '', 'asana.com')
        ? null
        : 'Paste a link from Asana, starting with https://app.asana.com.';
    case 'OTHER':
      return isWebLink(reference ?? '')
        ? null
        : 'Paste a link that starts with https://.';
  }
}

const reference = z
  .string()
  .trim()
  .max(2000, 'Use 2,000 characters or fewer.')
  .nullish()
  .transform((value) => value || null);

export const requirementSources = z
  .array(
    z
      .strictObject({ kind: z.enum(RequirementSourceKind), reference })
      .superRefine((source, context) => {
        const message = referenceProblem(source.kind, source.reference);
        if (message) {
          context.addIssue({ code: 'custom', path: ['reference'], message });
        }
      }),
  )
  .max(10, 'Add up to 10 places.');

export type RequirementSourceInput = z.output<
  typeof requirementSources
>[number];

/** Email, from the project inbox, unless someone says otherwise. */
export const DEFAULT_REQUIREMENT_SOURCES: RequirementSourceInput[] = [
  { kind: RequirementSourceKind.EMAIL, reference: null },
];

export const requirementSourceSchema = z.object({
  kind: z.enum(RequirementSourceKind),
  reference: z.string().nullable(),
});

/** FR-FEA-2: an email or a call is "From client". The first one listed decides which. */
export function featureSourceOf(
  sources: Pick<RequirementSourceInput, 'kind'>[],
): FeatureSource {
  for (const { kind } of sources) {
    if (kind === 'EMAIL') return FeatureSource.CLIENT_EMAIL;
    if (kind === 'RECORDING') return FeatureSource.CLIENT_CALL;
  }
  return FeatureSource.INTERNAL;
}
