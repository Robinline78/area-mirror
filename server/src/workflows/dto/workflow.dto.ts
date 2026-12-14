import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class WorkflowNodeDto {
  @ApiProperty({ example: 'trigger' })
  key!: string;

  @ApiProperty({ enum: ['TRIGGER', 'REACTION', 'CONDITION'] })
  kind!: 'TRIGGER' | 'REACTION' | 'CONDITION';

  @ApiProperty({ example: 'timer.every_day' })
  type!: string;

  @ApiProperty({ enum: ['MAIN', 'THEN', 'ELSE'] })
  branch!: 'MAIN' | 'THEN' | 'ELSE';

  @ApiProperty({ example: 0 })
  position!: number;

  @ApiProperty({ type: 'object', additionalProperties: true })
  params!: Record<string, unknown>;
}

export class WorkflowInputDto {
  @ApiProperty({ example: 'Daily reminder', minLength: 1, maxLength: 120 })
  name!: string;

  @ApiPropertyOptional({ default: false })
  enabled?: boolean;

  @ApiProperty({ type: [WorkflowNodeDto] })
  nodes!: WorkflowNodeDto[];
}

export class WorkflowResponseDto extends WorkflowInputDto {
  @ApiProperty({ example: '8ae42588-2541-49a7-b2a7-c2c201ad2020' })
  id!: string;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
