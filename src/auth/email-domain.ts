/** Written in ALLOWED_EMAIL_DOMAIN to let people in with any email address. */
export const ANY_DOMAIN = '*';

/** NFR-SEC-1: only accounts on the company domain, and not on look-alikes of it. */
export function isAllowedEmail(email: string, domain: string): boolean {
  const [mailbox, host, ...rest] = email.trim().toLowerCase().split('@');
  if (!mailbox || !host || rest.length > 0) return false;
  return domain === ANY_DOMAIN || host === domain.toLowerCase();
}
