import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SetWorkflowEnabledDto {
  @ApiProperty({ description: 'true pour activer, false pour désactiver', example: false })
  enabled!: boolean;
}

export class RunSummaryDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: ['RUNNING', 'SUSPENDED', 'SUCCEEDED', 'FAILED', 'REJECTED'] }) status!: string;
  @ApiPropertyOptional({ type: String, nullable: true }) error!: string | null;
  @ApiProperty() startedAt!: Date;
  @ApiPropertyOptional({ type: Date, nullable: true }) finishedAt!: Date | null;
  @ApiPropertyOptional({ type: Number, nullable: true, description: 'Durée en millisecondes' }) durationMs!: number | null;
}

export class RunStepDto {
  @ApiProperty() nodeKey!: string;
  @ApiProperty() nodeType!: string;
  @ApiProperty({ enum: ['RUNNING', 'SUSPENDED', 'SUCCEEDED', 'FAILED', 'REJECTED'] }) status!: string;
  @ApiPropertyOptional({ nullable: true, type: 'object', additionalProperties: true }) input!: unknown;
  @ApiPropertyOptional({ nullable: true, type: 'object', additionalProperties: true }) output!: unknown;
  @ApiPropertyOptional({ type: String, nullable: true }) error!: string | null;
  @ApiProperty() startedAt!: Date;
  @ApiPropertyOptional({ type: Date, nullable: true }) finishedAt!: Date | null;
  @ApiPropertyOptional({ type: Number, nullable: true, description: 'Durée en millisecondes' }) durationMs!: number | null;
}

export class RunDetailDto extends RunSummaryDto {
  @ApiProperty() workflowId!: string;
  @ApiProperty({ description: 'Nom du workflow au moment de l’exécution' }) workflowName!: string;
  @ApiProperty({ type: [RunStepDto] }) steps!: RunStepDto[];
  @ApiProperty({ description: 'Indique si le détail des nœuds a été supprimé par la politique de rétention' }) stepsPurged!: boolean;
}
