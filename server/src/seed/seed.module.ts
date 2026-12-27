import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { ServicesModule } from '../services/services.module.js';
import { WorkflowsService } from '../workflows/workflows.service.js';

/** Sans WorkflowsModule : le seed ne doit démarrer ni les hooks ni la purge de l'historique. */
@Module({
  imports: [PrismaModule, ServicesModule],
  providers: [WorkflowsService],
})
export class SeedModule {}
