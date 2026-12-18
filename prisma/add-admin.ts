import { isAllowedEmail } from '../src/auth/email-domain';
import { generatePassword, savePassword } from '../src/auth/password';
import {
  Department,
  ReviewLevel,
  SystemRole,
} from '../src/generated/prisma/enums';
import { allowedDomain, scriptClient } from './client';

/**
 * Gives someone admin access from the command line. Needed once per
 * environment, because only an admin can add people in the app:
 *
 *   pnpm admin:add person@growrwanda.com "Their Name"
 *
 * If that person is already on the team (same email or same name), they keep
 * their details, get this email, and become an admin. Someone who has no
 * password yet gets one, printed once.
 */
async function main() {
  const [rawEmail, rawName] = process.argv.slice(2).filter((a) => a !== '--');
  const email = rawEmail?.trim().toLowerCase();
  const name = rawName?.trim();
  if (!email || !name) {
    throw new Error('Usage: pnpm admin:add <email> "<name>"');
  }
  const domain = allowedDomain();
  if (!isAllowedEmail(email, domain)) {
    throw new Error(`Only @${domain} accounts can sign in. Got: ${email}`);
  }

  const prisma = scriptClient();
  try {
    const existing =
      (await prisma.user.findUnique({ where: { email } })) ??
      (await prisma.user.findFirst({
        where: { name: { equals: name, mode: 'insensitive' } },
      }));
    const admin = { email, role: SystemRole.ADMIN, active: true };
    const user = existing
      ? await prisma.user.update({ where: { id: existing.id }, data: admin })
      : await prisma.user.create({
          data: {
            ...admin,
            name,
            jobTitle: 'Admin',
            department: Department.ENGINEERING,
            reviewLevel: ReviewLevel.PEER,
          },
        });
    await prisma.auditLog.create({
      data: {
        action: 'user.admin_added_by_script',
        entity: 'User',
        entityId: user.id,
      },
    });
    const hasPassword = await prisma.password.count({
      where: { userId: user.id },
    });
    console.log(
      existing
        ? `${user.name} is now an admin and signs in as ${user.email}.`
        : `Added ${user.name} (${user.email}) as an admin. Set their job title, department and review level in the app.`,
    );
    if (!hasPassword) {
      const password = generatePassword();
      await savePassword(prisma, user.id, password);
      console.log(`Password: ${password}`);
      console.log('It is shown only now. They can change it after signing in.');
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
