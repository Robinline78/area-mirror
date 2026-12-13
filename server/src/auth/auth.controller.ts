import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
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
  @ApiResponse({ status: 422, description: 'Email ou mot de passe invalide', type: ApiErrorResponseDto })
  login(@Body() body: LoginDto) {
    return this.authService.login(body);
  }
}
