import { ApiProperty } from '@nestjs/swagger';

export class OidcAuthorizeDto {
  @ApiProperty({
    description: 'Adresse de l’app mobile où revenir après la connexion.',
    example: 'area://login',
  })
  returnUrl!: string;

  @ApiProperty({
    description:
      'Empreinte SHA-256, en base64url, d’une valeur secrète gardée par l’app (PKCE). Cette valeur sera demandée pour échanger le code de connexion.',
    example: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
  })
  codeChallenge!: string;
}

export class OidcAuthorizationDto {
  @ApiProperty({
    description: 'URL Google à ouvrir dans le navigateur du téléphone.',
    example: 'https://accounts.google.com/o/oauth2/v2/auth?client_id=...&state=...',
  })
  authorizationUrl!: string;
}
