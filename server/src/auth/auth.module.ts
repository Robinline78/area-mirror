import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { EmailService } from './email.service.js';
import { AuthGuard } from './auth.guard.js';
import { OidcController } from './oidc.controller.js';
import { OidcService } from './oidc.service.js';

@Module({
  controllers: [AuthController, OidcController],
  providers: [AuthService, EmailService, AuthGuard, OidcService],
  exports: [AuthService, AuthGuard],
})
export class AuthModule {}
