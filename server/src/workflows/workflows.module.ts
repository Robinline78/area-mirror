import { Module } from '@nestjs/common';
import { ServicesModule } from '../services/services.module.js';
import { ExecutorService } from './executor.service.js';
import { RunHistory } from './history/run-history.service.js';
import { RunRetention } from './history/run-retention.service.js';
import { HookPoller } from './hooks/hook-poller.service.js';
import { ServiceAccess } from './service-access.service.js';

@Module({
  imports: [ServicesModule],
  providers: [
    ExecutorService,
    ServiceAccess,
    HookPoller,
    RunHistory,
    RunRetention,
  ],
  exports: [ExecutorService, RunHistory],
})
export class WorkflowsModule {}
