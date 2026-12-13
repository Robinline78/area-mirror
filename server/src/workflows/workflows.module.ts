import { Module } from '@nestjs/common';
import type { RunReaction } from './engine/executor.js';
import { ExecutorService, REACTION_RUNNER } from './executor.service.js';

// Remplacé par le catalogue des services dans #102.
const notConnectedYet: RunReaction = () =>
  Promise.reject(new Error('No reaction runner configured yet'));

@Module({
  providers: [
    ExecutorService,
    { provide: REACTION_RUNNER, useValue: notConnectedYet },
  ],
  exports: [ExecutorService],
})
export class WorkflowsModule {}
