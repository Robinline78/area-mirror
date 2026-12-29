import { ApiProperty } from '@nestjs/swagger';

export class OAuthAuthorizationDto {
  @ApiProperty({
    description:
      'URL du fournisseur OAuth. Le client doit ouvrir cette URL dans le navigateur.',
    example: 'https://github.com/login/oauth/authorize?client_id=...&state=...',
  })
  authorizationUrl!: string;
}
