import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { LoginResponseDto } from './dto/login-response.dto.js';
import { ApiErrorResponseDto } from '../common/dto/api-error-response.dto.js';

@ApiTags('Authentification')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Connexion avec un compte local' })
  @ApiResponse({ status: 200, description: 'Connexion réussie', type: LoginResponseDto })
  @ApiResponse({ status: 400, description: 'Requête invalide', type: ApiErrorResponseDto })
  @ApiResponse({ status: 401, description: 'Identifiants invalides', type: ApiErrorResponseDto })
  @ApiResponse({ status: 422, description: 'Email ou mot de passe invalide', type: ApiErrorResponseDto })
  @ApiResponse({ status: 500, description: 'Erreur interne', type: ApiErrorResponseDto })
  login(@Body() body: LoginDto) {
    return this.authService.login(body);
  }
}
