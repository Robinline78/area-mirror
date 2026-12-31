import { Module } from '@nestjs/common';
import { AuthModule } from '../../auth/auth.module.js';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { ServiceCatalogSync } from '../service-catalog-sync.service.js';
import { ServicesModule } from '../services.module.js';
import { OAuthController } from './oauth.controller.js';
import { OAuthService } from './oauth.service.js';
import { OAuthTokenService } from './oauth-token.service.js';

@Module({
  imports: [AuthModule, PrismaModule, ServicesModule],
  controllers: [OAuthController],
  providers: [OAuthService, OAuthTokenService, ServiceCatalogSync],
  exports: [OAuthTokenService],
})
export class OAuthModule {}
