import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { UserDto } from '../../../user/v1/dtos/user.dto';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '../../password';

/** Never trimmed: spaces are allowed in a password. */
const password = (missing: string) =>
  z.string().min(1, missing).max(MAX_PASSWORD_LENGTH);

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

export class ChangePasswordDto extends createZodDto(
  z
    .strictObject({
      currentPassword: password('Enter your current password.'),
      newPassword: z
        .string()
        .min(
          MIN_PASSWORD_LENGTH,
          `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
        )
        .max(
          MAX_PASSWORD_LENGTH,
          `Use ${MAX_PASSWORD_LENGTH} characters or fewer.`,
        ),
    })
    .refine((body) => body.newPassword !== body.currentPassword, {
      path: ['newPassword'],
      message: 'Choose a password that is different from your current one.',
    }),
) {}
