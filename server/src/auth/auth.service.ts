import {
  Injectable,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async login(body: { email?: unknown; password?: unknown }) {
    if (
      typeof body?.email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email) ||
      typeof body.password !== 'string' ||
      body.password.length === 0 ||
      body.password.length > 1024
    ) {
      throw new UnprocessableEntityException('A valid email and password are required');
    }

    const user = await this.prisma.user.findUnique({
      where: { email: body.email.trim().toLowerCase() },
    });
    if (!user?.passwordHash || !this.verifyPassword(body.password, user.passwordHash)) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const secret = process.env.JWT_SECRET;
    if (!secret || Buffer.byteLength(secret) < 32) {
      throw new Error('JWT_SECRET must contain at least 32 bytes');
    }
    const now = Math.floor(Date.now() / 1000);
    const payload = Buffer.from(
      JSON.stringify({ sub: user.id, iat: now, exp: now + 3600 }),
    ).toString('base64url');
    const unsigned = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${payload}`;
    const signature = createHmac('sha256', secret).update(unsigned).digest('base64url');

    return {
      accessToken: `${unsigned}.${signature}`,
      tokenType: 'Bearer',
      expiresIn: 3600,
      user: { id: user.id, email: user.email },
    };
  }

  private verifyPassword(password: string, encoded: string): boolean {
    const [algorithm, salt, hash, extra] = encoded.split('$');
    if (algorithm !== 'scrypt' || !salt || !hash || extra !== undefined) return false;
    try {
      const expected = Buffer.from(hash, 'hex');
      if (expected.length !== 64) return false;
      const actual = scryptSync(password, salt, expected.length);
      return timingSafeEqual(actual, expected);
    } catch {
      return false;
    }
  }
}
