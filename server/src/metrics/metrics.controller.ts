import { Controller, Get, Header, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { MetricsGuard } from './metrics.guard.js';
import { MetricsService } from './metrics.service.js';
import { PROMETHEUS_CONTENT_TYPE } from './run-metrics.js';

// Hors du contrat OpenAPI, réservé aux routes des clients : voir docs/metriques.md.
@ApiExcludeController()
@Controller('metrics')
export class MetricsController {
  constructor(private readonly metrics: MetricsService) {}

  @Get()
  @UseGuards(MetricsGuard)
  @Header('Content-Type', PROMETHEUS_CONTENT_TYPE)
  read(): Promise<string> {
    return this.metrics.render();
  }
}
