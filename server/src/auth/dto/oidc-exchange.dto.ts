import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class OidcExchangeDto {
  @ApiProperty({ description: 'Short-lived, single-use code returned to the client after the Google login' })
  code!: string;

  @ApiPropertyOptional({
    description:
      'Mobile app only: secret value whose SHA-256 was sent as codeChallenge (PKCE)',
  })
  codeVerifier?: string;
}
