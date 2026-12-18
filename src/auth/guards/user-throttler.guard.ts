import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * Counts requests per person, not per address: everyone in the office shares
 * one IP address, so a per-address limit would lock the whole team out together.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: {
    user?: { id: string };
    ip?: string;
  }): Promise<string> {
    return req.user?.id ?? req.ip ?? 'unknown';
  }
}
