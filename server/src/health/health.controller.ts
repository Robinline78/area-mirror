import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { HealthService } from './health.service.js';
import { HealthResponseDto } from './health-response.dto.js';
import { ApiErrorResponseDto } from '../common/dto/api-error-response.dto.js';

@ApiTags('Santé')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'Vérifie la disponibilité de l’API et de PostgreSQL' })
  @ApiResponse({ status: 200, description: 'API et base disponibles', type: HealthResponseDto })
  @ApiResponse({
    status: 503,
    description: 'Base de données indisponible',
    type: ApiErrorResponseDto,
  })
  @ApiResponse({ status: 500, description: 'Erreur interne', type: ApiErrorResponseDto })
  check() {
    return this.healthService.check();
  }
}
