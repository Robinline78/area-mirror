import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service.js';

export type AuthenticatedRequest = Request & {
  auth: { sessionToken: string; user: { id: string; email: string } };
};

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const authorization = request.headers.authorization;
    const match = authorization?.match(/^Bearer\s+([A-Za-z0-9_-]{40,64})$/i);
    if (!match) throw new UnauthorizedException('A valid Bearer session is required');

    const sessionToken = match[1];
    const user = await this.authService.getSessionUser(sessionToken);
    (request as AuthenticatedRequest).auth = { sessionToken, user };
    return true;
  }
}
