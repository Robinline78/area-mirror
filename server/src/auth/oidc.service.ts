import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { createHash, createPublicKey, randomBytes, verify } from 'node:crypto';
import { parseReturnUrl } from '../common/return-url.js';
import { PrismaService } from '../prisma/prisma.service.js';

const PROVIDER = 'google';
const AUTHORIZATION_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const STATE_TTL_MS = 10 * 60 * 1000;
const LOGIN_CODE_TTL_MS = 2 * 60 * 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Un SHA-256 en base64url fait toujours 43 caractères. */
const CHALLENGE = /^[\w-]{43}$/;

/** Ce que l'app mobile envoie : où revenir, et le défi PKCE qui protège son code de connexion. */
type MobileApp = { returnUrl: string; appChallenge: string };

type GoogleClaims = {
  sub?: unknown;
  email?: unknown;
  email_verified?: unknown;
  iss?: unknown;
  aud?: unknown;
  exp?: unknown;
  iat?: unknown;
  nonce?: unknown;
};

@Injectable()
export class OidcService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Connexion depuis l'app mobile. Le code de connexion lui revient par un lien `area://`, qu'une
   * autre app du téléphone pourrait recevoir : il ne s'échange qu'avec la valeur secrète dont
   * `codeChallenge` est l'empreinte, et que seule l'app connaît.
   */
  async mobileAuthorizationUrl(requestedReturnUrl: unknown, codeChallenge: unknown): Promise<string> {
    const returnUrl = parseReturnUrl(requestedReturnUrl);
    if (returnUrl === undefined) {
      throw new UnprocessableEntityException('returnUrl is required');
    }
    if (typeof codeChallenge !== 'string' || !CHALLENGE.test(codeChallenge)) {
      throw new UnprocessableEntityException('codeChallenge must be a base64url SHA-256');
    }
    return this.authorizationUrl(undefined, { returnUrl, appChallenge: codeChallenge });
  }

  async authorizationUrl(linkUserId?: string, mobileApp?: MobileApp): Promise<string> {
    const config = this.config();
    const state = randomBytes(32).toString('base64url');
    const nonce = randomBytes(32).toString('base64url');
    const codeVerifier = randomBytes(32).toString('base64url');
    const now = new Date();
    await this.prisma.oidcAuthorizationState.deleteMany({
      where: { expiresAt: { lte: now } },
    });
    await this.prisma.oidcAuthorizationState.create({
      data: {
        stateHash: hash(state),
        nonce,
        codeVerifier,
        linkUserId: linkUserId ?? null,
        ...mobileApp,
        expiresAt: new Date(now.getTime() + STATE_TTL_MS),
      },
    });

    const url = new URL(AUTHORIZATION_URL);
    url.searchParams.set('client_id', config.clientId);
    url.searchParams.set('redirect_uri', config.redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('state', state);
    url.searchParams.set('nonce', nonce);
    url.searchParams.set('code_challenge', hash(codeVerifier, 'base64url'));
    url.searchParams.set('code_challenge_method', 'S256');
    return url.toString();
  }

  /** L'adresse de l'app mobile, ou null pour le web. À lire avant completeAuthorization, qui efface la demande. */
  async returnUrlOf(state: string | undefined): Promise<string | null> {
    if (typeof state !== 'string') return null;
    const authorization = await this.prisma.oidcAuthorizationState.findUnique({
      where: { stateHash: hash(state) },
      select: { returnUrl: true },
    });
    return authorization?.returnUrl ?? null;
  }

  async completeAuthorization(
    state: string | undefined,
    code: string | undefined,
    providerError: string | undefined,
  ): Promise<{ loginCode?: string; linked: boolean }> {
    if (!state) throw new BadRequestException('OIDC state is required');
    const stateHash = hash(state);
    const authorization = await this.prisma.oidcAuthorizationState.findUnique({
      where: { stateHash },
    });
    if (!authorization || authorization.expiresAt <= new Date()) {
      throw new BadRequestException('OIDC state is invalid or expired');
    }
    const consumed = await this.prisma.oidcAuthorizationState.deleteMany({
      where: { stateHash, expiresAt: { gt: new Date() } },
    });
    if (consumed.count !== 1) {
      throw new BadRequestException('OIDC state has already been used');
    }
    if (providerError || !code) {
      throw new BadRequestException('Google authorization was not completed');
    }

    const config = this.config();
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      code_verifier: authorization.codeVerifier,
    });
    const response = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      redirect: 'error',
    }).catch(() => undefined);
    if (!response?.ok) {
      throw new ServiceUnavailableException('Google token exchange failed');
    }
    const tokenBody: unknown = await response.json().catch(() => null);
    if (!isRecord(tokenBody) || typeof tokenBody.id_token !== 'string') {
      throw new ServiceUnavailableException('Google did not return an ID token');
    }
    const claims = await this.verifyIdToken(tokenBody.id_token, authorization.nonce, config.clientId);
    if (typeof claims.sub !== 'string' || typeof claims.email !== 'string' || claims.email_verified !== true) {
      throw new BadRequestException('Google account has no verified email');
    }

    const user = authorization.linkUserId
      ? await this.linkIdentity(authorization.linkUserId, claims.sub)
      : await this.findOrCreateUser(claims.sub, claims.email);

    if (authorization.linkUserId) return { linked: true };
    const loginCode = randomBytes(32).toString('base64url');
    await this.prisma.oidcLoginCode.create({
      data: {
        codeHash: hash(loginCode),
        userId: user.id,
        appChallenge: authorization.appChallenge,
        expiresAt: new Date(Date.now() + LOGIN_CODE_TTL_MS),
      },
    });
    return { loginCode, linked: false };
  }

  async exchangeLoginCode(code: unknown, codeVerifier?: unknown) {
    if (typeof code !== 'string' || code.length < 32 || code.length > 128) {
      throw new BadRequestException('A valid OIDC login code is required');
    }
    const codeHash = hash(code);
    const loginCode = await this.prisma.oidcLoginCode.findUnique({ where: { codeHash } });
    if (!loginCode || loginCode.expiresAt <= new Date()) {
      throw new BadRequestException('OIDC login code is invalid or expired');
    }
    // Vérifié avant d'effacer le code : une app qui l'aurait intercepté ne peut pas l'annuler.
    // Un code du web envoyé avec une valeur secrète est refusé aussi : il ne vient pas de l'app.
    if (challengeOf(codeVerifier) !== loginCode.appChallenge) {
      throw new BadRequestException('OIDC login code was requested by another client');
    }
    const consumed = await this.prisma.oidcLoginCode.deleteMany({
      where: { codeHash, expiresAt: { gt: new Date() } },
    });
    if (consumed.count !== 1) throw new BadRequestException('OIDC login code was already used');

    const user = await this.prisma.user.findUnique({ where: { id: loginCode.userId } });
    if (!user) throw new BadRequestException('AREA account no longer exists');
    if (user.disabledAt) {
      throw new ForbiddenException('This account has been disabled');
    }
    const sessionToken = randomBytes(32).toString('base64url');
    await this.prisma.authSession.create({
      data: {
        userId: user.id,
        tokenHash: hash(sessionToken),
        expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      },
    });
    return {
      sessionToken,
      tokenType: 'Bearer' as const,
      expiresIn: SESSION_TTL_MS / 1000,
      user: { id: user.id, email: user.email, role: user.role },
    };
  }

  private async linkIdentity(userId: string, subject: string) {
    const existing = await this.prisma.externalIdentity.findUnique({
      where: { provider_subject: { provider: PROVIDER, subject } },
    });
    if (existing) {
      if (existing.userId !== userId) throw new ConflictException('Google identity is linked to another AREA account');
      return { id: userId };
    }
    try {
      await this.prisma.externalIdentity.create({ data: { provider: PROVIDER, subject, userId } });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('Google identity is already linked');
      throw error;
    }
    return { id: userId };
  }

  private async findOrCreateUser(subject: string, emailValue: string) {
    const existingIdentity = await this.prisma.externalIdentity.findUnique({
      where: { provider_subject: { provider: PROVIDER, subject } },
      include: { user: true },
    });
    if (existingIdentity) return existingIdentity.user;

    const email = emailValue.trim().toLowerCase();
    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      throw new ConflictException('An AREA account already uses this email; sign in and link Google from that account');
    }
    try {
      return await this.prisma.user.create({
        data: {
          email,
          confirmedAt: new Date(),
          identities: { create: { provider: PROVIDER, subject } },
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        const racedIdentity = await this.prisma.externalIdentity.findUnique({
          where: { provider_subject: { provider: PROVIDER, subject } },
          include: { user: true },
        });
        if (racedIdentity) return racedIdentity.user;
        throw new ConflictException('An AREA account already uses this email; sign in and link Google from that account');
      }
      throw error;
    }
  }

  private async verifyIdToken(token: string, expectedNonce: string, clientId: string): Promise<GoogleClaims> {
    const parts = token.split('.');
    if (parts.length !== 3) throw new BadRequestException('Google ID token is malformed');
    let header: unknown;
    let claims: unknown;
    try {
      header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
      claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    } catch {
      throw new BadRequestException('Google ID token is malformed');
    }
    if (!isRecord(header) || header.alg !== 'RS256' || typeof header.kid !== 'string' || !isRecord(claims)) {
      throw new BadRequestException('Google ID token header is invalid');
    }
    const keyResponse = await fetch(JWKS_URL, { redirect: 'error' }).catch(() => undefined);
    if (!keyResponse?.ok) throw new ServiceUnavailableException('Google signing keys are unavailable');
    const keySet: unknown = await keyResponse.json().catch(() => null);
    const keys = isRecord(keySet) && Array.isArray(keySet.keys) ? keySet.keys : [];
    const jwk = keys.find((key) => isRecord(key) && key.kid === header.kid && key.kty === 'RSA');
    if (!isRecord(jwk)) throw new BadRequestException('Google signing key was not found');
    const signatureValid = verify(
      'RSA-SHA256',
      Buffer.from(`${parts[0]}.${parts[1]}`),
      createPublicKey({ key: jwk as JsonWebKey, format: 'jwk' }),
      Buffer.from(parts[2], 'base64url'),
    );
    const now = Math.floor(Date.now() / 1000);
    const audienceValid = claims.aud === clientId || (Array.isArray(claims.aud) && claims.aud.includes(clientId));
    if (
      !signatureValid ||
      (claims.iss !== 'https://accounts.google.com' && claims.iss !== 'accounts.google.com') ||
      !audienceValid ||
      typeof claims.exp !== 'number' || claims.exp <= now ||
      typeof claims.iat !== 'number' || claims.iat > now + 60 ||
      claims.nonce !== expectedNonce
    ) {
      throw new BadRequestException('Google ID token validation failed');
    }
    return claims as GoogleClaims;
  }

  private config() {
    const clientId = process.env.GOOGLE_OIDC_CLIENT_ID ?? '';
    const clientSecret = process.env.GOOGLE_OIDC_CLIENT_SECRET ?? '';
    const redirectUri = process.env.GOOGLE_OIDC_REDIRECT_URI ?? 'http://localhost:3000/auth/oidc/callback/google';
    if (!clientId || !clientSecret) {
      throw new ServiceUnavailableException('Google OIDC is not configured');
    }
    try {
      new URL(redirectUri);
    } catch {
      throw new ServiceUnavailableException('Google OIDC redirect URI is invalid');
    }
    return { clientId, clientSecret, redirectUri };
  }
}

function hash(value: string, encoding: 'hex' | 'base64url' = 'hex'): string {
  return createHash('sha256').update(value).digest(encoding);
}

/** L'empreinte à comparer à celle reçue au départ. null : le client n'a envoyé aucune valeur secrète. */
function challengeOf(codeVerifier: unknown): string | null {
  if (codeVerifier === undefined || codeVerifier === null) return null;
  if (typeof codeVerifier !== 'string') {
    throw new BadRequestException('codeVerifier must be a string');
  }
  return hash(codeVerifier, 'base64url');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUniqueViolation(error: unknown): boolean {
  return isRecord(error) && error.code === 'P2002';
}
