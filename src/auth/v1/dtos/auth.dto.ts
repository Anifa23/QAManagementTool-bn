import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { CreateUserDto, UserDto } from '../../../user/v1/dtos/user.dto';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '../../password';

/** Never trimmed: spaces are allowed in a password. */
const password = (missing: string) =>
  z.string().min(1, missing).max(MAX_PASSWORD_LENGTH);

const newPassword = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`)
  .max(MAX_PASSWORD_LENGTH, `Use ${MAX_PASSWORD_LENGTH} characters or fewer.`);

export class SignInDto extends createZodDto(
  z.strictObject({
    email: z.string().trim().toLowerCase().min(1, 'Enter your email.').max(254),
    password: password('Enter your password.'),
  }),
) {}

export class SignedInDto extends createZodDto(
  z.object({
    user: UserDto.schema,
    /** Goes into every token, so that a new password ends older sessions. */
    sessionKey: z.string(),
  }),
) {}

/**
 * What someone gives to create their own account. These fields are picked one
 * by one, so that a role, a review level or anything added to CreateUserDto
 * later stays something only an admin can set.
 */
export class SignUpDto extends createZodDto(
  CreateUserDto.schema
    .pick({ name: true, email: true, jobTitle: true, department: true })
    .extend({ password: newPassword }),
) {}

export class ChangePasswordDto extends createZodDto(
  z
    .strictObject({
      currentPassword: password('Enter your current password.'),
      newPassword,
    })
    .refine((body) => body.newPassword !== body.currentPassword, {
      path: ['newPassword'],
      message: 'Choose a password that is different from your current one.',
    }),
) {}
