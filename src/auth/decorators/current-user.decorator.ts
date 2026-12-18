import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';
import { User } from '../../generated/prisma/client';

export type AuthenticatedRequest = Request & { user?: User };

/** The signed-in person, freshly read from the database for this request. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): User | undefined =>
    ctx.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
