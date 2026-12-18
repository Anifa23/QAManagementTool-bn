import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { User } from '../../../generated/prisma/client';
import {
  Department,
  ReviewLevel,
  SystemRole,
} from '../../../generated/prisma/enums';

const name = z.string().trim().min(1, 'Enter a name.').max(120);
const email = z.string().trim().toLowerCase().pipe(z.email('Enter an email.'));
const jobTitle = z.string().trim().min(1, 'Enter a job title.').max(120);

/** FR-STD-5 */
export class CreateUserDto extends createZodDto(
  z.strictObject({
    name,
    email,
    jobTitle,
    department: z.enum(Department),
    reviewLevel: z.enum(ReviewLevel).default(ReviewLevel.PEER),
    role: z.enum(SystemRole).default(SystemRole.MEMBER),
  }),
) {}

/** FR-STD-4. Send only what changes. */
export class UpdateUserDto extends createZodDto(
  z.strictObject({
    name: name.optional(),
    email: email.optional(),
    jobTitle: jobTitle.optional(),
    department: z.enum(Department).optional(),
    reviewLevel: z.enum(ReviewLevel).optional(),
    role: z.enum(SystemRole).optional(),
  }),
) {}

export class UserDto extends createZodDto(
  z.object({
    id: z.uuid(),
    name: z.string(),
    email: z.string(),
    jobTitle: z.string(),
    department: z.enum(Department),
    reviewLevel: z.enum(ReviewLevel),
    role: z.enum(SystemRole),
    active: z.boolean(),
  }),
) {}

export function toUserDto(user: User) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    jobTitle: user.jobTitle,
    department: user.department,
    reviewLevel: user.reviewLevel,
    role: user.role,
    active: user.active,
  };
}
