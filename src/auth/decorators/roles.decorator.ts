import { SetMetadata } from '@nestjs/common';
import { SystemRole } from '../../generated/prisma/enums';

export const ROLES_KEY = 'roles';

/** Limits a route to these system roles (requirements §3.4). */
export const Roles = (...roles: SystemRole[]) => SetMetadata(ROLES_KEY, roles);
