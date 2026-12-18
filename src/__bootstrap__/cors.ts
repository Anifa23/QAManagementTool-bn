import { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import { NODE_ENV } from '../__helpers__';

/** Only for local web-app development against a dev or staging API. */
export const LOCAL_DEV_ORIGINS = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

/** APP_URL is the canonical web origin; localhost is allowed outside production. */
export function corsAllowedOrigins(input: {
  appUrl: string | undefined;
  environment: string | undefined;
}): string[] {
  const local = input.environment === NODE_ENV.PROD ? [] : LOCAL_DEV_ORIGINS;
  const origins = [input.appUrl, ...local].filter(
    (origin): origin is string => !!origin,
  );
  return [...new Set(origins.map((origin) => origin.replace(/\/$/, '')))];
}

/** Applies to every response, the SSE streams included. */
export function corsOptions(origins: string[]): CorsOptions {
  const allowed = new Set(origins);
  return {
    origin: (origin, callback) => {
      // No Origin header: same-origin, curl or a health check.
      callback(null, !origin || allowed.has(origin));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  };
}
