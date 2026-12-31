import { ApiProperty } from '@nestjs/swagger';

export class OidcExchangeResponseDto {
  @ApiProperty()
  sessionToken!: string;

  @ApiProperty({ example: 'Bearer' })
  tokenType!: 'Bearer';

  @ApiProperty({ example: 604800 })
  expiresIn!: number;

  @ApiProperty({ type: Object })
  user!: { id: string; email: string; role: 'USER' | 'ADMIN' };
}
