import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ServicesModule } from '../services/services.module.js';
import { OAuthModule } from '../services/oauth/oauth.module.js';
import { ExecutorService } from './executor.service.js';
import { RunHistory } from './history/run-history.service.js';
import { RunRecovery } from './history/run-recovery.service.js';
import { RunRetention } from './history/run-retention.service.js';
import { HookPoller } from './hooks/hook-poller.service.js';
import { ServiceAccess } from './service-access.service.js';
import { WorkflowsController } from './workflows.controller.js';
import { WorkflowsService } from './workflows.service.js';

@Module({
  imports: [ServicesModule, OAuthModule, AuthModule],
  controllers: [WorkflowsController],
  providers: [
    WorkflowsService,
    ExecutorService,
    ServiceAccess,
    HookPoller,
    RunHistory,
    RunRetention,
    RunRecovery,
  ],
  exports: [ExecutorService, RunHistory],
})
export class WorkflowsModule {}
