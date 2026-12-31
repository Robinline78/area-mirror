import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ServicesModule } from '../services/services.module.js';
import { WorkflowsModule } from '../workflows/workflows.module.js';
import { AdminLogService } from './admin-log.service.js';
import { AdminServicesService } from './admin-services.service.js';
import { AdminUsersService } from './admin-users.service.js';
import { AdminController } from './admin.controller.js';
import { AdminGuard } from './admin.guard.js';

@Module({
  imports: [AuthModule, ServicesModule, WorkflowsModule],
  controllers: [AdminController],
  providers: [
    AdminUsersService,
    AdminServicesService,
    AdminLogService,
    AdminGuard,
  ],
})
export class AdminModule {}
