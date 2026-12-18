import { SystemRole } from '../../../generated/prisma/enums';

interface TeamMember {
  id: string;
  name: string;
  role: SystemRole;
}

/** BR-TEAM-1: with fewer people, someone would have to review their own work. */
export const MIN_TEAM_SIZE = 2;

function isLastAdmin(team: TeamMember[], person: TeamMember): boolean {
  return (
    person.role === SystemRole.ADMIN &&
    !team.some(
      (other) => other.id !== person.id && other.role === SystemRole.ADMIN,
    )
  );
}

/** Why this person can't be removed from the active team, or null if they can. */
export function removalProblem(
  team: TeamMember[],
  person: TeamMember,
): string | null {
  if (team.length <= MIN_TEAM_SIZE) {
    return `The team needs at least ${MIN_TEAM_SIZE} people, so nobody has to review their own work. Add someone before removing ${person.name}.`;
  }
  if (isLastAdmin(team, person)) {
    return `${person.name} is the only admin. Make someone else an admin first.`;
  }
  return null;
}

/** Why this person's role can't change, or null if it can. */
export function roleChangeProblem(
  team: TeamMember[],
  person: TeamMember,
  nextRole: SystemRole | undefined,
): string | null {
  if (nextRole === SystemRole.MEMBER && isLastAdmin(team, person)) {
    return `${person.name} is the only admin. Make someone else an admin first.`;
  }
  return null;
}
