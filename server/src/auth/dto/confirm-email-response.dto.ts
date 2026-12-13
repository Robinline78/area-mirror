import { ApiProperty } from '@nestjs/swagger';

export class ConfirmEmailResponseDto {
  @ApiProperty({ example: 'Account confirmed. You can now sign in.' })
  message!: string;
}
