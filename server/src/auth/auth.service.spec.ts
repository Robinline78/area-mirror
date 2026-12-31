import { UnauthorizedException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { EmailService } from './email.service.js';
import { AuthService } from './auth.service.js';
import { hashPassword } from './password.js';

describe('AuthService registration and confirmation', () => {
  let service: AuthService;
  let user: {
    id: string;
    email: string;
    passwordHash: string;
    confirmedAt: Date | null;
  } | null;
  let confirmationHash: string | null;
  let sessionCreate: ReturnType<typeof vi.fn>;
  let confirmationLookup: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    user = null;
    confirmationHash = null;
    sessionCreate = vi.fn().mockResolvedValue({});

    const transaction = {
      user: {
        updateMany: vi.fn(async () => {
          if (!user || user.confirmedAt) return { count: 0 };
          user.confirmedAt = new Date();
          return { count: 1 };
        }),
      },
      emailConfirmationToken: {
        deleteMany: vi.fn(async () => {
          confirmationHash = null;
          return { count: 1 };
        }),
      },
    };

    confirmationLookup = vi.fn(async ({ where }: { where: { tokenHash: string } }) => {
      if (!user || !confirmationHash || where.tokenHash !== confirmationHash) {
        return null;
      }
      return {
        id: 'confirmation-id',
        userId: user.id,
        tokenHash: confirmationHash,
        expiresAt: new Date(Date.now() + 60_000),
        user,
      };
    });

    const prisma = {
      user: {
        findUnique: vi.fn(async () => user),
        create: vi.fn(async ({ data }: { data: { email: string; passwordHash: string } }) => {
          user = {
            id: 'user-id',
            email: data.email,
            passwordHash: data.passwordHash,
            confirmedAt: null,
          };
          return { id: user.id };
        }),
      },
      emailConfirmationToken: {
        upsert: vi.fn(async ({ create }: { create: { tokenHash: string } }) => {
          confirmationHash = create.tokenHash;
          return {};
        }),
        findUnique: confirmationLookup,
      },
      authSession: { create: sessionCreate },
      $transaction: vi.fn(async (callback: (tx: typeof transaction) => Promise<unknown>) =>
        callback(transaction),
      ),
    };
    const emailService = {
      isConfigured: false,
      assertDeliveryAvailable: vi.fn(),
      sendConfirmationLink: vi.fn().mockImplementation(async (_email: string, token: string) => `http://localhost:5173/confirm-email?token=${token}`),
    };
    service = new AuthService(
      prisma as unknown as PrismaService,
      emailService as unknown as EmailService,
    );
  });

  it('creates a hashed password, confirms once, then issues an opaque session token', async () => {
    const registration = await service.register({
      email: '  Alex@example.com ',
      password: 'a-long-test-password',
    });
    const confirmationUrl =
      'confirmationUrl' in registration
        ? registration.confirmationUrl
        : undefined;
    const confirmationToken = new URL(confirmationUrl!).searchParams.get('token')!;

    expect(registration.message).toContain('confirmation instructions');
    expect(confirmationToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(user?.email).toBe('alex@example.com');
    expect(user?.passwordHash).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
    expect(confirmationHash).toBe(
      createHash('sha256').update(confirmationToken!).digest('hex'),
    );

    await service.confirmEmail({ token: confirmationToken });
    expect(user?.confirmedAt).toBeInstanceOf(Date);
    expect(confirmationHash).toBeNull();
    await expect(service.confirmEmail({ token: confirmationToken })).rejects.toThrow(
      'Invalid or expired confirmation token',
    );

    const login = await service.login({
      email: 'alex@example.com',
      password: 'a-long-test-password',
    });
    expect(login.sessionToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(login.sessionToken).not.toContain('.');
    expect(login).not.toHaveProperty('accessToken');
    expect(sessionCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'user-id',
        tokenHash: createHash('sha256').update(login.sessionToken).digest('hex'),
      }),
    });
  });

  it('refuses login when the account has not been confirmed', async () => {
    user = {
      id: 'user-id',
      email: 'alex@example.com',
      passwordHash: 'scrypt$salt$invalid',
      confirmedAt: null,
    };

    await expect(
      service.login({ email: user.email, password: 'a-long-test-password' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(sessionCreate).not.toHaveBeenCalled();
  });
});

describe('disabled account', () => {
  const password = 'a-long-test-password';
  const setup = async (disabledAt: Date | null) => {
    const user = {
      id: 'user-id',
      email: 'alex@example.com',
      role: 'USER',
      passwordHash: await hashPassword(password),
      confirmedAt: new Date(),
      disabledAt,
    };
    const prisma = {
      user: { findUnique: vi.fn(async () => user) },
      authSession: {
        create: vi.fn(async () => ({})),
        findUnique: vi.fn(async () => ({
          revokedAt: null,
          expiresAt: new Date(Date.now() + 60_000),
          user,
        })),
      },
    };
    const service = new AuthService(
      prisma as unknown as PrismaService,
      {} as EmailService,
    );
    return { service, prisma, email: user.email };
  };

  it('is refused at login, but only told so with the right password', async () => {
    const { service, prisma, email } = await setup(new Date());

    await expect(service.login({ email, password })).rejects.toThrow(
      'This account has been disabled',
    );
    await expect(
      service.login({ email, password: 'a-wrong-password' }),
    ).rejects.toThrow('Invalid credentials');
    expect(prisma.authSession.create).not.toHaveBeenCalled();
  });

  it('is refused with a session that is still open', async () => {
    const { service } = await setup(new Date());

    await expect(service.getSessionUser('token')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('works again, with its role, once enabled', async () => {
    const { service, email } = await setup(null);

    await expect(service.login({ email, password })).resolves.toMatchObject({
      user: { id: 'user-id', email, role: 'USER' },
    });
    await expect(service.getSessionUser('token')).resolves.toEqual({
      id: 'user-id',
      email,
      role: 'USER',
    });
  });
});
