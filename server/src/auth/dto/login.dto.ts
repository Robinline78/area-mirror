import { ApiProperty } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({ example: 'alex@example.com', format: 'email' })
  email!: string;

  @ApiProperty({ example: 'correct-horse-battery-staple', writeOnly: true })
  password!: string;
}
