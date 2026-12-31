import {
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';

/** Un jeton de configuration, pas une session : Prometheus n'a pas de compte AREA. */
@Injectable()
export class MetricsGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const expected = process.env.METRICS_TOKEN;
    // Sans jeton configuré, la route est fermée plutôt que publique.
    if (!expected) throw new NotFoundException('Metrics are disabled');

    const { authorization } = context
      .switchToHttp()
      .getRequest<Request>().headers;
    const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token || !timingSafeEqual(digest(token), digest(expected))) {
      throw new UnauthorizedException('A valid metrics token is required');
    }
    return true;
  }
}

// timingSafeEqual exige deux valeurs de même longueur.
function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}
