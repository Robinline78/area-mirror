import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateWorkflowDto {
  @ApiProperty({
    example: 'Mon premier workflow',
    description: 'Nom du workflow',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({
    example: 'Un workflow de test',
    description: 'Description facultative du workflow',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}