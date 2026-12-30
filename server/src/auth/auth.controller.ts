import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedRequest } from './auth.guard.js';
import { AuthGuard } from './auth.guard.js';
import { SessionResponseDto } from './dto/session-response.dto.js';
import { AuthService } from './auth.service.js';
import { ConfirmEmailDto } from './dto/confirm-email.dto.js';
import { ConfirmEmailResponseDto } from './dto/confirm-email-response.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { LoginResponseDto } from './dto/login-response.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { RegisterResponseDto } from './dto/register-response.dto.js';
import { ApiErrorResponseDto } from '../common/dto/api-error-response.dto.js';

@ApiTags('Authentification')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Créer un compte local et demander sa confirmation',
  })
  @ApiResponse({
    status: 202,
    description: 'Instructions de confirmation envoyées',
    type: RegisterResponseDto,
  })
  @ApiResponse({ status: 422, description: 'Email ou mot de passe invalide', type: ApiErrorResponseDto })
  @ApiResponse({ status: 503, description: 'Envoi de courriel non disponible', type: ApiErrorResponseDto })
  register(@Body() body: RegisterDto) {
    return this.authService.register(body);
  }

  @Post('confirm-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirmer un compte à usage unique' })
  @ApiResponse({
    status: 200,
    description: 'Compte confirmé',
    type: ConfirmEmailResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Code de confirmation invalide ou expiré',
    type: ApiErrorResponseDto,
  })
  @ApiResponse({ status: 422, description: 'Code de confirmation mal formé', type: ApiErrorResponseDto })
  confirmEmail(@Body() body: ConfirmEmailDto) {
    return this.authService.confirmEmail(body);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Connexion avec un compte local' })
  @ApiResponse({
    status: 200,
    description: 'Connexion réussie',
    type: LoginResponseDto,
  })
  @ApiResponse({
    status: 401,
    description: 'Identifiants invalides ou compte non confirmé',
    type: ApiErrorResponseDto,
  })
  @ApiResponse({
    status: 403,
    description: 'Compte désactivé par un administrateur',
    type: ApiErrorResponseDto,
  })
  @ApiResponse({ status: 422, description: 'Email ou mot de passe invalide', type: ApiErrorResponseDto })
  login(@Body() body: LoginDto) {
    return this.authService.login(body);
  }

  @Get('me')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retourner le compte de la session courante' })
  @ApiResponse({ status: 200, description: 'Session valide', type: SessionResponseDto })
  @ApiResponse({ status: 401, description: 'Session absente, invalide ou expirée', type: ApiErrorResponseDto })
  me(@Req() request: AuthenticatedRequest) {
    return { user: request.auth.user };
  }

  @Post('logout')
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Révoquer la session courante' })
  @ApiResponse({ status: 204, description: 'Session fermée' })
  @ApiResponse({ status: 401, description: 'Session absente, invalide ou expirée', type: ApiErrorResponseDto })
  async logout(@Req() request: AuthenticatedRequest) {
    await this.authService.logout(request.auth.sessionToken);
  }
}
