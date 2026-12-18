import { WorkType } from '../../src/generated/prisma/enums';

/** Default written standards, one check per line (Requirments.md, Appendix A). */
export const DEFAULT_STANDARDS: Record<WorkType, string[]> = {
  CODE: [
    'Every acceptance criterion has a passing test',
    'No failing automated tests on the branch',
    'Errors are handled and shown to the user in plain words',
    'No secrets, keys or personal data in code or logs',
    'Money amounts use whole units (RWF has no decimals), never floating point',
    'Reviewed by someone other than the author',
  ],
  DESIGN: [
    'Matches the approved brand colours and type',
    'Works at 360px mobile width and on desktop',
    'Text contrast meets WCAG AA (4.5:1 for body text)',
    'Every state is designed: empty, loading, error, success',
    'Copy is in plain words, sentence case, no typos',
  ],
  ACCOUNTING_REPORTS: [
    'Totals add up and match the source ledger',
    'Bank balances reconcile to statements at period end',
    'Period, client name and currency are correct on every page',
    'Every adjustment has a short reason',
    'Any figure that moved more than 20% from last month is explained',
  ],
  DOCUMENTS: [
    'Correct client name, project name and dates',
    'No placeholder text left (TBD, lorem, [name])',
    'Version and date are shown',
    'Every claim is accurate and can be backed up',
  ],
  CLIENT_EMAILS: [
    'Addressed to the right person and client',
    'States the real status in plain words: done, in progress or blocked',
    'Every date and number is correct, and commitments are in the future',
    'Clear next step and who owns it',
    'No promises we have not agreed internally',
    'Short, friendly, no jargon',
  ],
};
