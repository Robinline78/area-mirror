import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RegisterResponseDto {
  @ApiProperty({
    example:
      'If the address can be registered, confirmation instructions have been sent.',
  })
  message!: string;

  @ApiPropertyOptional({
    description: 'Development only: confirmation URL when Resend is not configured.',
    example: 'http://localhost:5173/confirm-email?token=one-time-token',
  })
  confirmationUrl?: string;
}
