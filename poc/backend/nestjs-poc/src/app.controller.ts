import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

@ApiTags('Health')
@Controller()
export class AppController {
  @Get('health')
  @ApiOperation({
    summary: 'Vérifier que le serveur fonctionne',
  })
  checkHealth() {
    return {
      status: 'ok',
      message: 'NestJS API is running',
    };
  }
}