import { ApiProperty } from '@nestjs/swagger';

class SessionUserDto {
  @ApiProperty({ example: '7ad0f6c1-8a11-4ff9-9b9d-4c98e07e3841' })
  id!: string;

  @ApiProperty({ example: 'alex@example.com', format: 'email' })
  email!: string;

  @ApiProperty({ enum: ['USER', 'ADMIN'] })
  role!: 'USER' | 'ADMIN';
}

export class SessionResponseDto {
  @ApiProperty({ type: SessionUserDto })
  user!: SessionUserDto;
}
