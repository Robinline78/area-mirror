import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class OAuthSubscriptionDto {
  @ApiProperty({ example: 'github' })
  serviceId!: string;

  @ApiProperty({ enum: ['ACTIVE', 'NEEDS_REAUTH', 'REVOKED', 'DISCONNECTED'] })
  status!: 'ACTIVE' | 'NEEDS_REAUTH' | 'REVOKED' | 'DISCONNECTED';

  @ApiProperty({ example: true })
  connected!: boolean;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  expiresAt!: Date | null;
}

export class OAuthUnsubscribeDto {
  @ApiProperty({ example: true })
  disconnected!: true;

  @ApiProperty({
    description: 'Le fournisseur a confirmé la révocation distante du jeton.',
    example: true,
  })
  providerRevoked!: boolean;
}
