import { Module } from '@nestjs/common';
import { ServicesModule } from '../services/services.module.js';
import { ExecutorService } from './executor.service.js';
import { HookPoller } from './hooks/hook-poller.service.js';
import { ServiceAccess } from './service-access.service.js';

@Module({
  imports: [ServicesModule],
  providers: [ExecutorService, ServiceAccess, HookPoller],
  exports: [ExecutorService],
})
export class WorkflowsModule {}
