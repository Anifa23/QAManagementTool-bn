import { ANY_DOMAIN, isAllowedEmail } from '../src/auth/email-domain';
import { generatePassword, savePassword } from '../src/auth/password';
import {
  Department,
  ReviewLevel,
  SystemRole,
} from '../src/generated/prisma/enums';
import { allowedDomain, scriptClient } from './client';

/**
 * Makes someone an admin from the command line. Needed once per environment,
 * because everyone who signs up joins as a member:
 *
 *   pnpm admin:add person@growrwanda.com "Their Name"
 *
 * If that person is already on the team (same email or same name), they keep
 * their details, get this email, and become an admin.
 *
 * A new admin always gets a new password, printed once. Anyone can sign up
 * under any name, and nothing proves that an email is theirs, so a password
 * chosen before must not open an admin's account.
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
    throw new Error(
      domain === ANY_DOMAIN
        ? `That isn't an email address: ${email}`
        : `Only @${domain} accounts can sign in. Got: ${email}`,
    );
  }

  const prisma = scriptClient();
  try {
    const byEmail = await prisma.user.findUnique({
      where: { email },
      include: { password: { select: { userId: true } } },
    });
    if (
      byEmail?.active &&
      byEmail.role === SystemRole.ADMIN &&
      byEmail.password
    ) {
      console.log(`${byEmail.name} (${email}) is already an admin.`);
      console.log(`For a new password, run: pnpm user:password ${email}`);
      return;
    }

    const existing =
      byEmail ??
      (await prisma.user.findFirst({
        where: { name: { equals: name, mode: 'insensitive' } },
      }));
    const admin = { email, role: SystemRole.ADMIN, active: true };
    const password = generatePassword();
    // Together, so that the old password never opens an admin's account.
    const user = await prisma.$transaction(async (tx) => {
      const saved = existing
        ? await tx.user.update({ where: { id: existing.id }, data: admin })
        : await tx.user.create({
            data: {
              ...admin,
              name,
              jobTitle: 'Admin',
              department: Department.ENGINEERING,
              reviewLevel: ReviewLevel.PEER,
            },
          });
      await savePassword(tx, saved.id, password);
      await tx.auditLog.create({
        data: {
          action: 'user.admin_added_by_script',
          entity: 'User',
          entityId: saved.id,
        },
      });
      return saved;
    });

    console.log(
      existing
        ? `${user.name} is now an admin and signs in as ${user.email}.`
        : `Added ${user.name} (${user.email}) as an admin. Set their job title, department and review level in the app.`,
    );
    console.log(`Password: ${password}`);
    console.log('It is shown only now. They can change it after signing in.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
