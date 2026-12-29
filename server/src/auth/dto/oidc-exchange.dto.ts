import { ApiProperty } from '@nestjs/swagger';

export class OidcExchangeDto {
  @ApiProperty({ description: 'Short-lived, single-use code returned to the web callback' })
  code!: string;
}
