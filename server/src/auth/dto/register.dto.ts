import { ApiProperty } from '@nestjs/swagger';

export class RegisterDto {
  @ApiProperty({ example: 'alex@example.com', format: 'email' })
  email!: string;

  @ApiProperty({
    example: 'correct-horse-battery-staple',
    writeOnly: true,
    minLength: 12,
    maxLength: 128,
  })
  password!: string;
}
