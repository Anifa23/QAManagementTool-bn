import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { EVK } from '../../../__helpers__';
import { AuditService } from '../../../audit/v1/services/audit.service';
import { User } from '../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { API_TOKEN } from '../../auth.constants';
import { isAllowedEmail } from '../../email-domain';
import { hashPassword, savePassword, verifyPassword } from '../../password';

/** The same answer whatever was wrong, so it can't be used to find out who is on the team. */
const WRONG_SIGN_IN =
  "That email and password don't match. Check them and try again.";
const SESSION_ENDED = 'Your session has ended. Please sign in again.';

@Injectable()
export class AuthService {
  /** Checked when there is no real one, so that a wrong email takes as long as a wrong password. */
  private readonly decoy = hashPassword(randomUUID());

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Returns the person, and the key their tokens must carry from now on. */
  async signIn(
    email: string,
    password: string,
  ): Promise<{ user: User; sessionKey: string }> {
    const found = await this.prisma.user.findUnique({
      where: { email },
      include: { password: true },
    });
    const matches = await verifyPassword(
      password,
      found?.password?.hash ?? (await this.decoy),
    );
    const domain = this.config.getOrThrow<string>(EVK.ALLOWED_EMAIL_DOMAIN);
    if (
      !matches ||
      !found?.active ||
      !found.password ||
      !isAllowedEmail(email, domain)
    ) {
      throw new UnauthorizedException(WRONG_SIGN_IN);
    }

    const { password: saved, ...user } = found;
    await this.audit.record({
      userId: user.id,
      action: 'auth.sign_in',
      entity: 'User',
      entityId: user.id,
    });
    return { user, sessionKey: saved.sessionKey };
  }

  /** Changes a person's own password. Every session they have open ends. */
  async changePassword(user: User, current: string, next: string) {
    const saved = await this.prisma.password.findUnique({
      where: { userId: user.id },
    });
    if (!saved || !(await verifyPassword(current, saved.hash))) {
      throw new BadRequestException("Your current password isn't right.");
    }
    await this.prisma.$transaction(async (tx) => {
      await savePassword(tx, user.id, next);
      await this.audit.record(
        {
          userId: user.id,
          action: 'auth.password_change',
          entity: 'User',
          entityId: user.id,
        },
        tx,
      );
    });
  }

  /**
   * Turns a token from the web app into the person it belongs to. The person
   * is read from the database each time, so a role change or a removal takes
   * effect on their next request, not when their token runs out.
   */
  async authenticate(token: string): Promise<User> {
    const { email, sessionKey } = await this.verified(token);

    const domain = this.config.getOrThrow<string>(EVK.ALLOWED_EMAIL_DOMAIN);
    if (!isAllowedEmail(email, domain)) {
      throw new ForbiddenException(`Use your @${domain} account to sign in.`);
    }

    const found = await this.prisma.user.findUnique({
      where: { email },
      include: { password: { select: { sessionKey: true } } },
    });
    if (!found?.active) {
      throw new ForbiddenException(
        "You're not on the Second Look team yet. Ask an admin to add you.",
      );
    }
    const { password, ...user } = found;
    // The password has changed since this session began.
    if (!password || password.sessionKey !== sessionKey) {
      throw new UnauthorizedException(SESSION_ENDED);
    }
    return user;
  }

  private async verified(
    token: string,
  ): Promise<{ email: string; sessionKey: unknown }> {
    try {
      const payload = await this.jwt.verifyAsync<{
        email?: unknown;
        sessionKey?: unknown;
      }>(token, {
        secret: this.config.getOrThrow<string>(EVK.AUTH_SECRET),
        // Pinned, so a token can't choose its own verification algorithm.
        algorithms: [API_TOKEN.algorithm],
        issuer: API_TOKEN.issuer,
        audience: API_TOKEN.audience,
        maxAge: API_TOKEN.maxAge,
      });
      if (typeof payload.email === 'string' && payload.email) {
        return {
          email: payload.email.trim().toLowerCase(),
          sessionKey: payload.sessionKey,
        };
      }
    } catch {
      // Expired, tampered with or not ours: the same answer for all of them.
    }
    throw new UnauthorizedException(SESSION_ENDED);
  }
}
