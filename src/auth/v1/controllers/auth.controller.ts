import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ZodResponse } from 'nestjs-zod';
import { User } from '../../../generated/prisma/client';
import { toUserDto, UserDto } from '../../../user/v1/dtos/user.dto';
import { UserService } from '../../../user/v1/services/user.service';
import { CurrentUser } from '../../decorators/current-user.decorator';
import { Public } from '../../decorators/public.decorator';
import {
  ChangePasswordDto,
  SignedInDto,
  SignInDto,
  SignUpDto,
} from '../dtos/auth.dto';
import { AuthService } from '../services/auth.service';

/** How often a password can be tried, so that nobody can guess their way in. */
const TRIES = { limit: 10, ttl: 15 * 60_000 };

/**
 * How many accounts one address can ask for. The web app makes these calls, so
 * this counts everyone who uses it together: enough for a whole team joining on
 * the same morning, too few to fill the team list with made-up people.
 */
const SIGN_UPS = { limit: 30, ttl: 15 * 60_000 };

/** The account being tried. The web app makes these calls, so the address is always its own. */
const account = (req: { body?: { email?: unknown } }) =>
  String(req.body?.email ?? '')
    .trim()
    .toLowerCase()
    .slice(0, 254);

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly users: UserService,
  ) {}

  /** Someone creates their own account. They can sign in straight away. */
  @Post('sign-up')
  @Public()
  @Throttle({ default: SIGN_UPS })
  @ZodResponse({ status: 201, type: UserDto })
  async signUp(@Body() body: SignUpDto) {
    return toUserDto(await this.users.signUp(body));
  }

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
