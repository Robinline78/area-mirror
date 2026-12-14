import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { EmailService } from './email.service.js';

const PASSWORD_HASH_BYTES = 64;
const PASSWORD_MIN_LENGTH = 12;
const PASSWORD_MAX_LENGTH = 128;
const CONFIRMATION_TTL_MS = 24 * 60 * 60 * 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const GENERIC_REGISTER_MESSAGE =
  'If the address can be registered, confirmation instructions have been sent.';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
  ) {}

  async register(body: { email?: unknown; password?: unknown }) {
    const { email, password } = this.validateRegistration(body);
    this.emailService.assertDeliveryAvailable();

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      if (
        !existing.confirmedAt &&
        existing.passwordHash &&
        (await this.verifyPassword(password, existing.passwordHash))
      ) {
        return this.issueConfirmation(existing.id, email);
      }
      return { message: GENERIC_REGISTER_MESSAGE };
    }

    const passwordHash = await this.hashPassword(password);
    let user;
    try {
      user = await this.prisma.user.create({
        data: { email, passwordHash },
        select: { id: true },
      });
    } catch (error) {
      // Avoid exposing whether an address is already registered if concurrent
      // registration requests race on the unique email constraint.
      const racedUser = await this.prisma.user.findUnique({ where: { email } });
      if (!racedUser) throw error;
      if (
        !racedUser.confirmedAt &&
        racedUser.passwordHash &&
        (await this.verifyPassword(password, racedUser.passwordHash))
      ) {
        return this.issueConfirmation(racedUser.id, email);
      }
      return { message: GENERIC_REGISTER_MESSAGE };
    }

    return this.issueConfirmation(user.id, email);
  }

  async confirmEmail(body: { token?: unknown }) {
    if (
      typeof body?.token !== 'string' ||
      body.token.length < 20 ||
      body.token.length > 128
    ) {
      throw new UnprocessableEntityException(
        'A valid confirmation token is required',
      );
    }

    const tokenHash = this.hashToken(body.token);
    const confirmation = await this.prisma.emailConfirmationToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (
      !confirmation ||
      confirmation.expiresAt <= new Date() ||
      confirmation.user.confirmedAt
    ) {
      throw new BadRequestException('Invalid or expired confirmation token');
    }

    await this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.user.updateMany({
        where: { id: confirmation.userId, confirmedAt: null },
        data: { confirmedAt: new Date() },
      });
      if (updated.count !== 1) {
        throw new BadRequestException('Invalid or expired confirmation token');
      }
      await transaction.emailConfirmationToken.deleteMany({
        where: { id: confirmation.id, tokenHash },
      });
    });

    return { message: 'Account confirmed. You can now sign in.' };
  }

  async login(body: { email?: unknown; password?: unknown }) {
    if (
      typeof body?.email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email) ||
      typeof body.password !== 'string' ||
      body.password.length === 0 ||
      body.password.length > 1024
    ) {
      throw new UnprocessableEntityException(
        'A valid email and password are required',
      );
    }

    const email = body.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (
      !user?.passwordHash ||
      !user.confirmedAt ||
      !(await this.verifyPassword(body.password, user.passwordHash))
    ) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Opaque bearer session credential; only its digest is persisted.
    const sessionToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
    await this.prisma.authSession.create({
      data: {
        userId: user.id,
        tokenHash: this.hashToken(sessionToken),
        expiresAt,
      },
    });

    return {
      sessionToken,
      tokenType: 'Bearer',
      expiresIn: SESSION_TTL_MS / 1000,
      user: { id: user.id, email: user.email },
    };
  }

  async getSessionUser(sessionToken: string) {
    const session = await this.prisma.authSession.findUnique({
      where: { tokenHash: this.hashToken(sessionToken) },
      include: { user: true },
    });
    if (!session || session.revokedAt || session.expiresAt <= new Date()) {
      throw new UnauthorizedException('Session is invalid or expired');
    }
    return { id: session.user.id, email: session.user.email };
  }

  async logout(sessionToken: string) {
    await this.prisma.authSession.updateMany({
      where: { tokenHash: this.hashToken(sessionToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private validateRegistration(body: { email?: unknown; password?: unknown }) {
    if (
      typeof body?.email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()) ||
      typeof body.password !== 'string' ||
      body.password.length < PASSWORD_MIN_LENGTH ||
      body.password.length > PASSWORD_MAX_LENGTH
    ) {
      throw new UnprocessableEntityException(
        `A valid email and a password between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters are required`,
      );
    }
    return { email: body.email.trim().toLowerCase(), password: body.password };
  }

  private async issueConfirmation(userId: string, email: string) {
    const token = randomBytes(32).toString('base64url');
    await this.prisma.emailConfirmationToken.upsert({
      where: { userId },
      update: {
        tokenHash: this.hashToken(token),
        expiresAt: new Date(Date.now() + CONFIRMATION_TTL_MS),
        createdAt: new Date(),
      },
      create: {
        userId,
        tokenHash: this.hashToken(token),
        expiresAt: new Date(Date.now() + CONFIRMATION_TTL_MS),
      },
    });
    const confirmationUrl = await this.emailService.sendConfirmationLink(email, token);

    return {
      message: GENERIC_REGISTER_MESSAGE,
      ...(process.env.NODE_ENV !== 'production' &&
      !this.emailService.isConfigured
        ? { confirmationUrl }
        : {}),
    };
  }

  private async hashPassword(password: string) {
    const salt = randomBytes(16).toString('hex');
    const hash = await this.deriveKey(password, salt);
    return `scrypt$${salt}$${hash.toString('hex')}`;
  }

  private async verifyPassword(password: string, encoded: string) {
    const [algorithm, salt, hash, extra] = encoded.split('$');
    if (
      algorithm !== 'scrypt' ||
      !salt ||
      !hash ||
      extra !== undefined ||
      !/^[\da-f]{128}$/i.test(hash)
    ) {
      return false;
    }

    try {
      const expected = Buffer.from(hash, 'hex');
      const actual = await this.deriveKey(password, salt);
      return timingSafeEqual(actual, expected);
    } catch {
      return false;
    }
  }

  private deriveKey(password: string, salt: string) {
    return new Promise<Buffer>((resolve, reject) => {
      scrypt(
        password,
        salt,
        PASSWORD_HASH_BYTES,
        { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
        (error, derivedKey) => {
          if (error) reject(error);
          else resolve(derivedKey);
        },
      );
    });
  }

  private hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }
}
