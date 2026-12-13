import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AboutParameterDto {
  @ApiProperty({ example: 'message' })
  name!: string;

  @ApiProperty({ enum: ['string', 'number', 'boolean', 'object'] })
  type!: string;

  @ApiProperty({ example: true })
  required!: boolean;

  @ApiPropertyOptional({ example: 'Text to send' })
  description?: string;
}

export class AboutNodeDto {
  @ApiProperty({ example: 'trigger', enum: ['trigger', 'reaction'] })
  kind!: 'trigger' | 'reaction';

  @ApiProperty({ example: 'github.issue_opened' })
  type!: string;

  @ApiProperty({ example: 'Issue opened' })
  name!: string;

  @ApiPropertyOptional({ example: 'Runs when a new issue is opened.' })
  description?: string;

  @ApiProperty({ type: [AboutParameterDto] })
  parameters!: AboutParameterDto[];

  @ApiProperty({ type: [String], example: ['issue.title', 'issue.url'] })
  outputs!: readonly string[];
}

export class AboutServiceDto {
  @ApiProperty({ example: 'github' })
  id!: string;

  @ApiProperty({ example: 'GitHub' })
  name!: string;

  @ApiPropertyOptional({ example: 'Issues and pull requests.' })
  description?: string;

  @ApiProperty({ enum: ['oauth2', 'none'] })
  auth!: 'oauth2' | 'none';

  @ApiProperty({ type: [AboutNodeDto] })
  actions!: AboutNodeDto[];

  @ApiProperty({ type: [AboutNodeDto] })
  reactions!: AboutNodeDto[];
}

export class AboutResponseDto {
  @ApiProperty({ example: '1.0.0', description: 'Version of the about.json response schema.' })
  schemaVersion!: string;

  @ApiProperty({ type: [AboutServiceDto] })
  services!: AboutServiceDto[];
}
