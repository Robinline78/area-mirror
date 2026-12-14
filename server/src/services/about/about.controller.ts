import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ServiceCatalog } from '../catalog/service-catalog.js';
import { AboutResponseDto } from './about.dto.js';

@ApiTags('Découverte des services')
@Controller('about.json')
export class AboutController {
  constructor(private readonly catalog: ServiceCatalog) {}

  @Get()
  @ApiOperation({ summary: 'Découvrir les services, actions et réactions disponibles' })
  @ApiResponse({ status: 200, description: 'Catalogue courant et version de son schéma', type: AboutResponseDto })
  getAbout(): AboutResponseDto {
    return {
      schemaVersion: '1.0.0',
      services: this.catalog.describe(),
    };
  }
}
