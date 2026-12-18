import {
  randomBytes,
  randomInt,
  randomUUID,
  scrypt,
  timingSafeEqual,
} from 'node:crypto';
import { Prisma } from '../generated/prisma/client';

export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 200;

/**
 * OWASP's scrypt setting for 32 MB of memory per check. The cost is stored with
 * each hash, so it can be raised later without breaking existing passwords.
 */
const COST = { N: 2 ** 15, r: 8, p: 3 };
const KEY_BYTES = 32;

function derive(
  password: string,
  salt: Buffer,
  { N, r, p }: typeof COST,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    // The same password typed on two keyboards can be different characters
    // underneath ("é" or "e" + accent). Normalising makes them equal.
    scrypt(
      password.normalize('NFKC'),
      salt,
      KEY_BYTES,
      { N, r, p, maxmem: 256 * N * r },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });
}

/** `scrypt$32768$8$3$<salt>$<key>` */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, COST);
  return [
    'scrypt',
    COST.N,
    COST.r,
    COST.p,
    salt.toString('base64'),
    key.toString('base64'),
  ].join('$');
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const [scheme, N, r, p, salt, key] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !key) return false;
  const expected = Buffer.from(key, 'base64');
  const actual = await derive(password, Buffer.from(salt, 'base64'), {
    N: Number(N),
    r: Number(r),
    p: Number(p),
  });
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** Without letters and digits that look alike when read out or copied by hand. */
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/** A first password to hand to someone, for example `k7wm-x2pd-9hqa-tz4e`. */
export function generatePassword(): string {
  const letter = () => ALPHABET[randomInt(ALPHABET.length)];
  const group = () => Array.from({ length: 4 }, letter).join('');
  return Array.from({ length: 4 }, group).join('-');
}

/** What is stored for a password. The key is new each time, which ends older sessions. */
export async function passwordRecord(password: string) {
  return { hash: await hashPassword(password), sessionKey: randomUUID() };
}

/** Sets a person's password and ends every session they have open. */
export async function savePassword(
  db: Pick<Prisma.TransactionClient, 'password'>,
  userId: string,
  password: string,
): Promise<void> {
  const data = await passwordRecord(password);
  await db.password.upsert({
    where: { userId },
    update: data,
    create: { userId, ...data },
  });
}
