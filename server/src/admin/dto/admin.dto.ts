import { ApiProperty } from '@nestjs/swagger';
import { WorkflowNodeDto } from '../../workflows/dto/workflow.dto.js';

export class SetEnabledDto {
  @ApiProperty({
    description: 'true pour réactiver, false pour désactiver',
    example: false,
  })
  enabled!: boolean;
}

export class AdminUserDto {
  @ApiProperty() id!: string;
  @ApiProperty({ format: 'email' }) email!: string;
  @ApiProperty({ enum: ['USER', 'ADMIN'] }) role!: 'USER' | 'ADMIN';
  @ApiProperty() createdAt!: Date;
  @ApiProperty({ type: Date, nullable: true }) confirmedAt!: Date | null;
  @ApiProperty({
    type: Date,
    nullable: true,
    description: 'null si le compte est actif',
  })
  disabledAt!: Date | null;
  @ApiProperty() workflowCount!: number;
}

export class AdminUserListDto {
  @ApiProperty({ description: 'Nombre total de comptes trouvés' })
  total!: number;
  @ApiProperty({ type: [AdminUserDto] }) users!: AdminUserDto[];
}

export class AdminSubscriptionDto {
  @ApiProperty({ example: 'github' }) serviceId!: string;
  @ApiProperty({ enum: ['ACTIVE', 'NEEDS_REAUTH', 'REVOKED'] })
  status!: string;
  @ApiProperty() createdAt!: Date;
}

export class AdminUserDetailDto extends AdminUserDto {
  @ApiProperty({
    type: [AdminSubscriptionDto],
    description: 'Services connectés, sans leurs jetons',
  })
  subscriptions!: AdminSubscriptionDto[];
}

export class AdminWorkflowDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() enabled!: boolean;
  @ApiProperty() createdAt!: Date;
  @ApiProperty() updatedAt!: Date;
  @ApiProperty({
    type: [WorkflowNodeDto],
    description: 'Les paramètres sensibles sont remplacés par « [redacted] »',
  })
  nodes!: WorkflowNodeDto[];
}

export class AdminServiceDto {
  @ApiProperty({ example: 'github' }) id!: string;
  @ApiProperty({ example: 'GitHub' }) name!: string;
  @ApiProperty({ enum: ['none', 'oauth2'] }) auth!: string;
  @ApiProperty({
    type: Date,
    nullable: true,
    description: 'null si le service est actif',
  })
  disabledAt!: Date | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Email de l’administrateur qui l’a désactivé',
  })
  disabledBy!: string | null;
  @ApiProperty({
    description: 'Workflows activés qui utilisent ce service',
  })
  activeWorkflows!: number;
  @ApiProperty() connectedAccounts!: number;
}

export class AdminLogEntryDto {
  @ApiProperty() id!: string;
  @ApiProperty({
    enum: [
      'USER_DISABLED',
      'USER_ENABLED',
      'SERVICE_DISABLED',
      'SERVICE_ENABLED',
      'ADMIN_GRANTED',
      'ADMIN_REVOKED',
    ],
  })
  action!: string;
  @ApiProperty({ description: 'Id de l’utilisateur ou du service visé' })
  targetId!: string;
  @ApiProperty({ description: 'Email ou nom du service au moment de l’action' })
  targetLabel!: string;
  @ApiProperty() createdAt!: Date;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'null pour une commande lancée sur le serveur',
  })
  actorId!: string | null;
  @ApiProperty({ type: String, nullable: true })
  actorEmail!: string | null;
}

export class AdminLogDto {
  @ApiProperty() total!: number;
  @ApiProperty({ type: [AdminLogEntryDto] }) entries!: AdminLogEntryDto[];
}
