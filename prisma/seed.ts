import { ANY_DOMAIN } from '../src/auth/email-domain';
import { savePassword } from '../src/auth/password';
import { WorkType } from '../src/generated/prisma/enums';
import { allowedDomain, scriptClient } from './client';
import { DEFAULT_STANDARDS } from './seed-data/standards';
import { INITIAL_TEAM } from './seed-data/team';

/**
 * Seeds the default standards everywhere, and the initial team outside
 * production only: its emails are placeholders (see seed-data/team.ts). In
 * production, add the first admin with `pnpm admin:add`.
 *
 * With SEED_PASSWORD set, everyone on the team who has no password gets that
 * one. Leave it unset on any server that other people can reach.
 *
 * Safe to run again. It creates what is missing and never overwrites a
 * standard or a person that someone has since edited in the app.
 *
 * The sample projects (Requirments.md §16) are not here yet; they come with
 * the features that use them, and must never run in production.
 */
async function main() {
  const prisma = scriptClient();
  try {
    for (const workType of Object.values(WorkType)) {
      await prisma.standard.upsert({
        where: { workType },
        update: {},
        create: { workType, lines: DEFAULT_STANDARDS[workType] },
      });
    }

    if (process.env.NODE_ENV === 'production') {
      console.log('Seed finished: standards only, because this is production.');
      return;
    }

    // Matched by name, which is unique: once an admin corrects someone's email
    // in the app, running the seed again must not add that person twice.
    const allowed = allowedDomain();
    const domain = allowed === ANY_DOMAIN ? 'growrwanda.com' : allowed;
    for (const { mailbox, ...person } of INITIAL_TEAM) {
      const user = await prisma.user.upsert({
        where: { name: person.name },
        update: {},
        create: { email: `${mailbox}@${domain}`, ...person },
        include: { password: { select: { userId: true } } },
      });
      const password = process.env.SEED_PASSWORD;
      if (password && user.active && !user.password) {
        await savePassword(prisma, user.id, password);
      }
    }
    const [standards, users] = await Promise.all([
      prisma.standard.count(),
      prisma.user.count(),
    ]);
    console.log(`Seed finished: ${standards} standards, ${users} people.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
