import { Module } from '@nestjs/common';
import { ServicesModule } from '../services/services.module.js';
import { ExecutorService } from './executor.service.js';

@Module({
  imports: [ServicesModule],
  providers: [ExecutorService],
  exports: [ExecutorService],
})
export class WorkflowsModule {}
