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
  @ApiResponse({ status: 302, description: 'Retour vers l’application web' })
  async callback(
    @Query('state') state: string | undefined,
    @Query('code') code: string | undefined,
    @Query('error') providerError: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    const webUrl = new URL(process.env.WEB_APP_URL ?? 'http://localhost:5173');
    try {
      const result = await this.oidc.completeAuthorization(state, code, providerError);
      if (result.linked) {
        webUrl.pathname = '/';
        webUrl.searchParams.set('oidc', 'linked');
      } else {
        webUrl.pathname = '/login';
        webUrl.searchParams.set('oidc_code', result.loginCode!);
      }
    } catch (error) {
      webUrl.pathname = '/login';
      webUrl.searchParams.set(
        'oidc',
        error instanceof ConflictException && error.message.includes('already uses this email')
          ? 'link_required'
          : 'error',
      );
    }
    response.redirect(HttpStatus.FOUND, webUrl.toString());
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
  exchange(@Body() body: OidcExchangeDto): ReturnType<OidcService['exchangeLoginCode']> {
    return this.oidc.exchangeLoginCode(body.code);
  }
}
