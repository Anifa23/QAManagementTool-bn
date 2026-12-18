import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** Opens a route to callers who aren't signed in. Every other route needs a token. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
