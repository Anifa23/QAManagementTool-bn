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

/** Blank means "not given". */
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use ${max.toLocaleString('en-US')} characters or fewer.`)
    .nullish()
    .transform((value) => value || null);

/**
 * One place to fetch requirements from. An email is known by its subject and a
 * recording by the name of the meeting, so that nobody has to guess which one
 * is meant. Other tools have a link that says so.
 */
const requirementSource = z
  .strictObject({
    kind: z.enum(RequirementSourceKind),
    subject: text(500),
    reference: text(2000),
  })
  .superRefine(({ kind, subject, reference }, context) => {
    const refuse = (field: 'subject' | 'reference', message: string) =>
      context.addIssue({ code: 'custom', path: [field], message });
    switch (kind) {
      case 'EMAIL':
        if (!subject) refuse('subject', 'Enter the subject of the email.');
        // Left out, it is the mailbox of whoever saves the feature.
        if (reference && !z.email().safeParse(reference).success) {
          refuse('reference', 'Enter the full email address of the mailbox.');
        }
        break;
      case 'RECORDING':
        if (!subject) refuse('subject', 'Enter the name of the meeting.');
        if (reference && !isWebLink(reference)) {
          refuse(
            'reference',
            'Paste the link to the recording or its transcript.',
          );
        }
        break;
      case 'ASANA':
        if (!isWebLink(reference ?? '', 'asana.com')) {
          refuse(
            'reference',
            'Paste a link from Asana, starting with https://app.asana.com.',
          );
        }
        break;
      case 'OTHER':
        if (!isWebLink(reference ?? '')) {
          refuse('reference', 'Paste a link that starts with https://.');
        }
    }
  });

export const requirementSources = z
  .array(requirementSource)
  .max(10, 'Add up to 10 places.');

export type RequirementSourceInput = z.output<typeof requirementSource>;

export const requirementSourceSchema = z.object({
  kind: z.enum(RequirementSourceKind),
  subject: z.string().nullable(),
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
