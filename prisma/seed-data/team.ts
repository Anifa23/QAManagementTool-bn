import {
  Department,
  ReviewLevel,
  SystemRole,
} from '../../src/generated/prisma/enums';

export interface SeedUser {
  /** The part before the @. The domain comes from ALLOWED_EMAIL_DOMAIN. */
  mailbox: string;
  name: string;
  jobTitle: string;
  department: Department;
  reviewLevel: ReviewLevel;
  role: SystemRole;
}

/**
 * The initial team (Requirments.md §3.5), for development and staging.
 *
 * The emails are guesses: confirm each one, because people sign in with them.
 * The director and CEO rows are placeholders until open question Q1 is answered.
 */
export const INITIAL_TEAM: SeedUser[] = [
  {
    mailbox: 'anifa',
    name: 'Anifa',
    jobTitle: 'QA lead',
    department: Department.ENGINEERING,
    reviewLevel: ReviewLevel.LEAD,
    role: SystemRole.ADMIN,
  },
  {
    mailbox: 'habib',
    name: 'Habib',
    jobTitle: 'Software engineer',
    department: Department.ENGINEERING,
    reviewLevel: ReviewLevel.LEAD,
    role: SystemRole.MEMBER,
  },
  {
    mailbox: 'kay',
    name: 'Kay',
    jobTitle: 'Senior graphic designer',
    department: Department.DESIGN,
    reviewLevel: ReviewLevel.PEER,
    role: SystemRole.MEMBER,
  },
  {
    mailbox: 'clement',
    name: 'Clement',
    jobTitle: 'Senior product designer',
    department: Department.DESIGN,
    reviewLevel: ReviewLevel.LEAD,
    role: SystemRole.MEMBER,
  },
  {
    mailbox: 'queen',
    name: 'Queen',
    jobTitle: 'Associate recruiter',
    department: Department.OPERATIONS,
    reviewLevel: ReviewLevel.PEER,
    role: SystemRole.MEMBER,
  },
  {
    mailbox: 'uzziel',
    name: 'Uzziel',
    jobTitle: 'Client services manager',
    department: Department.ACCOUNTING,
    reviewLevel: ReviewLevel.PEER,
    role: SystemRole.MEMBER,
  },
  {
    mailbox: 'cedrick',
    name: 'Cedrick',
    jobTitle: 'Client services manager',
    department: Department.ACCOUNTING,
    reviewLevel: ReviewLevel.PEER,
    role: SystemRole.MEMBER,
  },
  {
    mailbox: 'patriote',
    name: 'Patriote',
    jobTitle: 'Client services manager',
    department: Department.ACCOUNTING,
    reviewLevel: ReviewLevel.PEER,
    role: SystemRole.MEMBER,
  },
  {
    mailbox: 'delivery-director',
    name: 'Delivery director',
    jobTitle: 'Director (placeholder)',
    department: Department.LEADERSHIP,
    reviewLevel: ReviewLevel.DIRECTOR,
    role: SystemRole.MEMBER,
  },
  {
    mailbox: 'ceo',
    name: 'CEO',
    jobTitle: 'CEO (placeholder)',
    department: Department.LEADERSHIP,
    reviewLevel: ReviewLevel.CEO,
    role: SystemRole.MEMBER,
  },
];
