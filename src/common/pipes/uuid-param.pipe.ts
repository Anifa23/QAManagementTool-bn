import { NotFoundException, ParseUUIDPipe } from '@nestjs/common';

/**
 * For `:id` route params. An id that isn't a UUID can't match anything, so it
 * gets the same 404 as an id that doesn't exist.
 */
export function uuidParam(notFoundMessage: string) {
  return new ParseUUIDPipe({
    exceptionFactory: () => new NotFoundException(notFoundMessage),
  });
}
