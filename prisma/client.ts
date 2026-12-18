import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

/** A database client for the command-line scripts in this folder. */
export function scriptClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL is not set. Copy .env.example to .env first.',
    );
  }
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

export function allowedDomain() {
  return (process.env.ALLOWED_EMAIL_DOMAIN || 'growrwanda.com').toLowerCase();
}
