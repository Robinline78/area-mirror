import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { AuthGuard, type AuthenticatedRequest } from '../../auth/auth.guard.js';
import { ApiErrorResponseDto } from '../../common/dto/api-error-response.dto.js';
import { OAuthAuthorizationDto } from './dto/oauth-authorization.dto.js';
import {
  OAuthSubscriptionDto,
  OAuthUnsubscribeDto,
} from './dto/oauth-subscription.dto.js';
import { OAuthService } from './oauth.service.js';

@ApiTags('Connexions aux services')
@Controller('services')
export class OAuthController {
  constructor(private readonly oauth: OAuthService) {}

  @Post(':serviceId/oauth/authorize')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Préparer la connexion OAuth et obtenir son URL de redirection',
  })
  @ApiParam({ name: 'serviceId', example: 'github' })
  @ApiResponse({
    status: 200,
    description: 'URL vers laquelle le client doit rediriger le navigateur',
    type: OAuthAuthorizationDto,
  })
  @ApiResponse({
    status: 401,
    description: 'Session absente, invalide ou expirée',
    type: ApiErrorResponseDto,
  })
  @ApiResponse({
    status: 503,
    description: 'OAuth non configuré pour ce service',
    type: ApiErrorResponseDto,
  })
  async authorize(
    @Param('serviceId') serviceId: string,
    @Req() request: AuthenticatedRequest,
  ): Promise<OAuthAuthorizationDto> {
    return {
      authorizationUrl: await this.oauth.authorizationUrl(
        request.auth.user.id,
        serviceId,
      ),
    };
  }

  @Get('oauth/callback/:serviceId')
  @ApiOperation({ summary: 'Recevoir le retour du fournisseur OAuth' })
  @ApiParam({ name: 'serviceId', example: 'github' })
  @ApiQuery({
    name: 'state',
    required: true,
    description: 'Valeur de sécurité à usage unique créée au démarrage du flux',
  })
  @ApiQuery({
    name: 'code',
    required: false,
    description: 'Code fourni après autorisation',
  })
  @ApiQuery({
    name: 'error',
    required: false,
    description: 'Refus d’autorisation communiqué par le fournisseur',
  })
  @ApiResponse({
    status: 302,
    description: 'Retour vers l’application web avec le résultat de connexion',
  })
  async callback(
    @Param('serviceId') serviceId: string,
    @Query('state') state: string | undefined,
    @Query('code') code: string | undefined,
    @Query('error') providerError: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    let result: 'connected' | 'error' = 'connected';
    try {
      await this.oauth.completeAuthorization(
        serviceId,
        state,
        code,
        providerError,
      );
    } catch {
      result = 'error';
    }
    const redirect = new URL(
      process.env.WEB_APP_URL ?? 'http://localhost:5173',
    );
    redirect.searchParams.set('oauth', result);
    redirect.searchParams.set('service', serviceId);
    response.redirect(HttpStatus.FOUND, redirect.toString());
  }

  @Get(':serviceId/subscription')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Consulter l’état de la connexion à un service' })
  @ApiParam({ name: 'serviceId', example: 'github' })
  @ApiResponse({
    status: 200,
    description: 'État de la connexion, sans exposer de jeton',
    type: OAuthSubscriptionDto,
  })
  @ApiResponse({
    status: 401,
    description: 'Session absente, invalide ou expirée',
    type: ApiErrorResponseDto,
  })
  subscription(
    @Param('serviceId') serviceId: string,
    @Req() request: AuthenticatedRequest,
  ): Promise<OAuthSubscriptionDto> {
    return this.oauth.subscription(request.auth.user.id, serviceId);
  }

  @Delete(':serviceId/subscription')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Se déconnecter d’un service et révoquer son jeton',
  })
  @ApiParam({ name: 'serviceId', example: 'github' })
  @ApiResponse({
    status: 200,
    description:
      'Connexion supprimée; indique si le fournisseur a confirmé la révocation',
    type: OAuthUnsubscribeDto,
  })
  @ApiResponse({
    status: 401,
    description: 'Session absente, invalide ou expirée',
    type: ApiErrorResponseDto,
  })
  unsubscribe(
    @Param('serviceId') serviceId: string,
    @Req() request: AuthenticatedRequest,
  ): Promise<OAuthUnsubscribeDto> {
    return this.oauth.unsubscribe(request.auth.user.id, serviceId);
  }
}
