import { INestApplication, VersioningType } from '@nestjs/common';
import { json, urlencoded } from 'express';

/** Routes served outside /api/v1, for load balancers and uptime checks. */
export const UNPREFIXED_ROUTES = ['health'];

/**
 * Everything is served under /api/v1 (Requirments.md §11). Validation, error
 * shape and serialization are registered as global providers in AppModule so
 * they can use dependency injection.
 */
export function createCommonServerStart(app: INestApplication) {
  app
    .setGlobalPrefix('api', { exclude: UNPREFIXED_ROUTES })
    // Sources are capped at 150,000 characters (FR-SRC-4); leave headroom.
    .use(json({ limit: '1mb' }))
    .use(urlencoded({ extended: true, limit: '1mb' }))
    .enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
}
