import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ValidationIssueDto {
  @ApiProperty({ example: 'unknown_param' })
  rule!: string;

  @ApiPropertyOptional({ example: 'node_3' })
  nodeKey?: string;

  @ApiProperty({ example: 'Unknown parameter "x"' })
  message!: string;
}

export class ApiErrorResponseDto {
  @ApiProperty({ example: 422, description: 'HTTP status code' })
  statusCode!: number;

  @ApiProperty({ example: 'UNPROCESSABLE_ENTITY' })
  code!: string;

  @ApiProperty({ example: 'A valid email and password are required' })
  message!: string;

  @ApiPropertyOptional({ type: [ValidationIssueDto] })
  errors?: ValidationIssueDto[];

  @ApiProperty({ example: '2026-12-11T12:00:00.000Z', format: 'date-time' })
  timestamp!: string;

  @ApiProperty({ example: '/auth/login' })
  path!: string;
}
