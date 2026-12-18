/** NFR-SEC-1: only accounts on the company domain, and not on look-alikes of it. */
export function isAllowedEmail(email: string, domain: string): boolean {
  const parts = email.trim().toLowerCase().split('@');
  return (
    parts.length === 2 && parts[0] !== '' && parts[1] === domain.toLowerCase()
  );
}
