import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class OAuthAuthorizeDto {
  @ApiPropertyOptional({
    description:
      'Adresse de l’app mobile où revenir après l’autorisation. Absente : retour vers le client web.',
    example: 'area://services',
  })
  returnUrl?: string;
}

export class OAuthAuthorizationDto {
  @ApiProperty({
    description:
      'URL du fournisseur OAuth. Le client doit ouvrir cette URL dans le navigateur.',
    example: 'https://github.com/login/oauth/authorize?client_id=...&state=...',
  })
  authorizationUrl!: string;
}
