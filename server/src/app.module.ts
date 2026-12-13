import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { HealthModule } from './health/health.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { WorkflowsModule } from './workflows/workflows.module.js';

@Module({
  imports: [PrismaModule, HealthModule, AuthModule, WorkflowsModule],
})
export class AppModule {}
