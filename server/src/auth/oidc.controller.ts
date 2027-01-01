import {
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AuthGuard, type AuthenticatedRequest } from './auth.guard.js';
import { ApiErrorResponseDto } from '../common/dto/api-error-response.dto.js';
import { OidcAuthorizationDto, OidcAuthorizeDto } from './dto/oidc-authorize.dto.js';
import { OidcExchangeDto } from './dto/oidc-exchange.dto.js';
import { OidcExchangeResponseDto } from './dto/oidc-exchange-response.dto.js';
import { OidcService } from './oidc.service.js';

@ApiTags('Authentification')
@Controller('auth/oidc')
export class OidcController {
  constructor(private readonly oidc: OidcService) {}

  @Get('google')
  @ApiOperation({ summary: 'Commencer une connexion avec Google' })
  @ApiResponse({ status: 302, description: 'Redirection vers Google' })
  async login(@Res() response: Response): Promise<void> {
    response.redirect(HttpStatus.FOUND, await this.oidc.authorizationUrl());
  }

  @Get('callback/google')
  @ApiOperation({ summary: 'Callback OIDC de Google' })
  @ApiResponse({ status: 302, description: 'Retour vers le client web ou l’app mobile' })
  async callback(
    @Query('state') state: string | undefined,
    @Query('code') code: string | undefined,
    @Query('error') providerError: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    // À lire en premier : completeAuthorization efface la demande.
    const returnUrl = await this.oidc.returnUrlOf(state);
    const target = new URL(returnUrl ?? process.env.WEB_APP_URL ?? 'http://localhost:5173');
    // L'adresse de l'app mobile désigne déjà son écran de connexion.
    if (returnUrl === null) target.pathname = '/login';
    try {
      const result = await this.oidc.completeAuthorization(state, code, providerError);
      if (result.linked) {
        target.pathname = '/';
        target.searchParams.set('oidc', 'linked');
      } else {
        target.searchParams.set('oidc_code', result.loginCode!);
      }
    } catch (error) {
      target.searchParams.set(
        'oidc',
        error instanceof ConflictException && error.message.includes('already uses this email')
          ? 'link_required'
          : 'error',
      );
    }
    response.redirect(HttpStatus.FOUND, target.toString());
  }

  @Post('google/authorize')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Commencer une connexion avec Google depuis l’app mobile' })
  @ApiResponse({ status: 200, type: OidcAuthorizationDto })
  @ApiResponse({
    status: 422,
    description: 'Adresse de retour ou défi PKCE refusé',
    type: ApiErrorResponseDto,
  })
  @ApiResponse({
    status: 503,
    description: 'Connexion Google non configurée sur ce serveur',
    type: ApiErrorResponseDto,
  })
  async authorize(@Body() body?: OidcAuthorizeDto): Promise<OidcAuthorizationDto> {
    return {
      authorizationUrl: await this.oidc.mobileAuthorizationUrl(
        body?.returnUrl,
        body?.codeChallenge,
      ),
    };
  }

  @Post('google/link')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Lier Google au compte AREA connecté' })
  @ApiResponse({ status: 200, description: 'URL Google pour confirmer la liaison' })
  @ApiResponse({ status: 401, type: ApiErrorResponseDto })
  async link(@Req() request: AuthenticatedRequest): Promise<{ authorizationUrl: string }> {
    return { authorizationUrl: await this.oidc.authorizationUrl(request.auth.user.id) };
  }

  @Post('exchange')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Échanger le code OIDC à usage unique contre une session AREA' })
  @ApiResponse({ status: 200, type: OidcExchangeResponseDto })
  @ApiResponse({ status: 400, type: ApiErrorResponseDto })
  @ApiResponse({
    status: 403,
    description: 'Compte désactivé par un administrateur',
    type: ApiErrorResponseDto,
  })
  exchange(@Body() body: OidcExchangeDto): ReturnType<OidcService['exchangeLoginCode']> {
    return this.oidc.exchangeLoginCode(body.code, body.codeVerifier);
  }
}
