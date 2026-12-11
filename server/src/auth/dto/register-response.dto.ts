import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RegisterResponseDto {
  @ApiProperty({
    example:
      'If the address can be registered, confirmation instructions have been sent.',
  })
  message!: string;

  @ApiPropertyOptional({
    description:
      'Development only: one-time confirmation code when SMTP is not configured.',
    example: 's3cure-one-time-code',
  })
  confirmationToken?: string;
}
