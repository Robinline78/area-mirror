import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/auth.guard.js';

/** À placer après AuthGuard, qui relit le rôle en base à chaque requête : un rôle retiré l'est aussitôt. */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { auth } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (auth?.user.role !== 'ADMIN') {
      throw new ForbiddenException('Administrator role required');
    }
    return true;
  }
}
