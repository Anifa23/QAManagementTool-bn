/**
 * The token contract with the web app (lib/api-token.ts in QAManagementTool-fn).
 * After sign-in, the web app signs short-lived HS256 tokens with AUTH_SECRET.
 * Each one carries the person's `email` and the `sessionKey` that sign-in
 * returned. Change both sides together.
 */
export const API_TOKEN = {
  algorithm: 'HS256',
  issuer: 'second-look-web',
  audience: 'second-look-api',
  /** Refuse anything older, even if it was signed with a longer expiry. */
  maxAge: '1h',
} as const;
