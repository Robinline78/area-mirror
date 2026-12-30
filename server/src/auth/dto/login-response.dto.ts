import { ApiProperty } from '@nestjs/swagger';

class LoginUserDto {
  @ApiProperty({ example: '7ad0f6c1-8a11-4ff9-9b9d-4c98e07e3841' })
  id!: string;

  @ApiProperty({ example: 'alex@example.com', format: 'email' })
  email!: string;

  @ApiProperty({ enum: ['USER', 'ADMIN'] })
  role!: 'USER' | 'ADMIN';
}

export class LoginResponseDto {
  @ApiProperty({
    description: 'Jeton de session opaque à envoyer dans Authorization: Bearer',
  })
  sessionToken!: string;

  @ApiProperty({ example: 'Bearer' })
  tokenType!: string;

  @ApiProperty({
    example: 604800,
    description: 'Durée absolue maximale de la session en secondes',
  })
  expiresIn!: number;

  @ApiProperty({ type: LoginUserDto })
  user!: LoginUserDto;
}
