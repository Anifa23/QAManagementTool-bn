import { generatePassword, savePassword } from '../src/auth/password';
import { scriptClient } from './client';

/**
 * Gives someone on the team a new password, for their first sign-in or when
 * they have forgotten theirs. It is printed once, and it signs them out
 * everywhere:
 *
 *   pnpm user:password person@growrwanda.com
 */
async function main() {
  const [email] = process.argv.slice(2).filter((a) => a !== '--');
  if (!email) throw new Error('Usage: pnpm user:password <email>');

  const prisma = scriptClient();
  try {
    const user = await prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
    if (!user?.active) {
      throw new Error(`Nobody on the team has the email ${email}.`);
    }
    const password = generatePassword();
    await savePassword(prisma, user.id, password);
    await prisma.auditLog.create({
      data: {
        action: 'user.password_set_by_script',
        entity: 'User',
        entityId: user.id,
      },
    });
    console.log(`New password for ${user.name} (${user.email}): ${password}`);
    console.log('It is shown only now. They can change it after signing in.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
