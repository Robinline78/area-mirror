import { ApiProperty } from '@nestjs/swagger';

export class ConfirmEmailDto {
  @ApiProperty({
    description:
      'One-time code received by email (or returned by the API in development).',
    example: 's3cure-one-time-code',
  })
  token!: string;
}
