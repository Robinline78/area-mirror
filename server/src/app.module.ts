import { Module } from '@nestjs/common';
import { AdminModule } from './admin/admin.module.js';
import { AuthModule } from './auth/auth.module.js';
import { HealthModule } from './health/health.module.js';
import { MetricsModule } from './metrics/metrics.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ServicesModule } from './services/services.module.js';
import { WorkflowsModule } from './workflows/workflows.module.js';
import { AboutModule } from './services/about/about.module.js';
import { OAuthModule } from './services/oauth/oauth.module.js';

@Module({
  imports: [
    PrismaModule,
    HealthModule,
    AuthModule,
    ServicesModule,
    AboutModule,
    OAuthModule,
    WorkflowsModule,
    AdminModule,
    MetricsModule,
  ],
})
export class AppModule {}
