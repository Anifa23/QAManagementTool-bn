import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ZodResponse } from 'nestjs-zod';
import { User } from '../../../generated/prisma/client';
import { toUserDto } from '../../../user/v1/dtos/user.dto';
import { CurrentUser } from '../../decorators/current-user.decorator';
import { Public } from '../../decorators/public.decorator';
import { ChangePasswordDto, SignedInDto, SignInDto } from '../dtos/auth.dto';
import { AuthService } from '../services/auth.service';

/** How often a password can be tried, so that nobody can guess their way in. */
const TRIES = { limit: 10, ttl: 15 * 60_000 };

/** The account being tried. The web app makes these calls, so the address is always its own. */
const account = (req: { body?: { email?: unknown } }) =>
  String(req.body?.email ?? '')
    .trim()
    .toLowerCase()
    .slice(0, 254);

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** The web app's server calls this, and then signs tokens for this person. */
  @Post('sign-in')
  @Public()
  @Throttle({ default: { ...TRIES, getTracker: account } })
  @HttpCode(200)
  @ZodResponse({ status: 200, type: SignedInDto })
  async signIn(@Body() body: SignInDto) {
    const { user, sessionKey } = await this.auth.signIn(
      body.email,
      body.password,
    );
    return { user: toUserDto(user), sessionKey };
  }

  @Post('password')
  @ApiBearerAuth('access-token')
  @Throttle({ default: TRIES })
  @HttpCode(204)
  async changePassword(
    @Body() body: ChangePasswordDto,
    @CurrentUser() user: User,
  ): Promise<void> {
    await this.auth.changePassword(
      user,
      body.currentPassword,
      body.newPassword,
    );
  }
}
