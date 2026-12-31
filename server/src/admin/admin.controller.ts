import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Query,
  Req,
  UnprocessableEntityException,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard.js';
import { ApiErrorResponseDto } from '../common/dto/api-error-response.dto.js';
import { RunDetailDto, RunSummaryDto } from '../workflows/dto/workflow-run.dto.js';
import { RunHistory } from '../workflows/history/run-history.service.js';
import { AdminLogService } from './admin-log.service.js';
import { AdminServicesService } from './admin-services.service.js';
import { AdminUsersService } from './admin-users.service.js';
import { AdminGuard } from './admin.guard.js';
import {
  AdminLogDto,
  AdminServiceDto,
  AdminUserDetailDto,
  AdminUserListDto,
  AdminWorkflowDto,
  SetEnabledDto,
} from './dto/admin.dto.js';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

@ApiTags('Administration')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Session requise', type: ApiErrorResponseDto })
@ApiResponse({ status: 403, description: 'Rôle administrateur requis', type: ApiErrorResponseDto })
@UseGuards(AuthGuard, AdminGuard)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly users: AdminUsersService,
    private readonly services: AdminServicesService,
    private readonly log: AdminLogService,
    private readonly runHistory: RunHistory,
  ) {}

  @Get('users')
  @ApiOperation({ summary: 'Lister les comptes, du plus récent au plus ancien' })
  @ApiQuery({ name: 'search', required: false, description: 'Partie de l’email' })
  @ApiQuery({ name: 'limit', required: false, type: Number, minimum: 1, maximum: MAX_LIMIT, example: DEFAULT_LIMIT })
  @ApiQuery({ name: 'offset', required: false, type: Number, minimum: 0, example: 0 })
  @ApiResponse({ status: 200, type: AdminUserListDto })
  @ApiResponse({ status: 400, description: 'Pagination invalide', type: ApiErrorResponseDto })
  listUsers(
    @Query('search') search?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.users.list({ search: text('search', search), ...page(limit, offset) });
  }

  @Get('users/:id')
  @ApiOperation({ summary: 'Lire un compte et l’état de ses connexions, sans ses jetons' })
  @ApiResponse({ status: 200, type: AdminUserDetailDto })
  @ApiResponse({ status: 404, description: 'Compte introuvable', type: ApiErrorResponseDto })
  getUser(@Param('id') id: string) {
    return this.users.get(id);
  }

  @Patch('users/:id/enabled')
  @ApiOperation({ summary: 'Désactiver un compte (sessions fermées, workflows arrêtés) ou le réactiver' })
  @ApiResponse({ status: 200, type: AdminUserDetailDto })
  @ApiResponse({ status: 404, description: 'Compte introuvable', type: ApiErrorResponseDto })
  @ApiResponse({ status: 409, description: 'Un administrateur ne peut pas désactiver son propre compte', type: ApiErrorResponseDto })
  @ApiResponse({ status: 422, description: 'La valeur enabled doit être un booléen', type: ApiErrorResponseDto })
  setUserEnabled(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: SetEnabledDto,
  ) {
    return this.users.setEnabled(request.auth.user.id, id, enabledOf(body));
  }

  @Get('users/:id/workflows')
  @ApiOperation({ summary: 'Consulter les workflows d’un compte, paramètres sensibles masqués' })
  @ApiResponse({ status: 200, type: [AdminWorkflowDto] })
  @ApiResponse({ status: 404, description: 'Compte introuvable', type: ApiErrorResponseDto })
  listWorkflows(@Param('id') id: string) {
    return this.users.workflows(id);
  }

  // L'historique reste celui de RunHistory (ADR-0007) : l'administration le lit, sans copie.
  @Get('users/:id/workflows/:workflowId/runs')
  @ApiOperation({ summary: 'Lire l’historique des exécutions d’un workflow' })
  @ApiQuery({ name: 'limit', required: false, type: Number, minimum: 1, maximum: MAX_LIMIT, example: DEFAULT_LIMIT })
  @ApiResponse({ status: 200, type: [RunSummaryDto] })
  @ApiResponse({ status: 400, description: 'Pagination invalide', type: ApiErrorResponseDto })
  @ApiResponse({ status: 404, description: 'Workflow introuvable', type: ApiErrorResponseDto })
  async listRuns(
    @Param('id') userId: string,
    @Param('workflowId') workflowId: string,
    @Query('limit') limit?: string,
  ) {
    const runs = await this.runHistory.listRuns(userId, workflowId, page(limit).limit);
    if (!runs) throw new NotFoundException('Workflow not found');
    return runs;
  }

  @Get('users/:id/workflows/:workflowId/runs/:runId')
  @ApiOperation({ summary: 'Lire une exécution et le résultat de chaque nœud' })
  @ApiResponse({ status: 200, type: RunDetailDto })
  @ApiResponse({ status: 404, description: 'Exécution introuvable', type: ApiErrorResponseDto })
  async getRun(
    @Param('id') userId: string,
    @Param('workflowId') workflowId: string,
    @Param('runId') runId: string,
  ) {
    const run = await this.runHistory.getRun(userId, runId);
    if (run?.workflowId !== workflowId) throw new NotFoundException('Run not found');
    return run;
  }

  @Get('services')
  @ApiOperation({ summary: 'Lister les services, leur état et leur utilisation' })
  @ApiResponse({ status: 200, type: [AdminServiceDto] })
  listServices() {
    return this.services.list();
  }

  @Patch('services/:id/enabled')
  @ApiOperation({ summary: 'Désactiver un service (les workflows qui en dépendent s’arrêtent) ou le réactiver' })
  @ApiResponse({ status: 200, type: AdminServiceDto })
  @ApiResponse({ status: 404, description: 'Service introuvable', type: ApiErrorResponseDto })
  @ApiResponse({ status: 422, description: 'La valeur enabled doit être un booléen', type: ApiErrorResponseDto })
  setServiceEnabled(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: SetEnabledDto,
  ) {
    return this.services.setEnabled(request.auth.user.id, id, enabledOf(body));
  }

  @Get('log')
  @ApiOperation({ summary: 'Lire le journal des actions d’administration' })
  @ApiQuery({ name: 'targetId', required: false, description: 'Id d’un utilisateur ou d’un service' })
  @ApiQuery({ name: 'limit', required: false, type: Number, minimum: 1, maximum: MAX_LIMIT, example: DEFAULT_LIMIT })
  @ApiQuery({ name: 'offset', required: false, type: Number, minimum: 0, example: 0 })
  @ApiResponse({ status: 200, type: AdminLogDto })
  @ApiResponse({ status: 400, description: 'Pagination invalide', type: ApiErrorResponseDto })
  listLog(
    @Query('targetId') targetId?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.log.list({ targetId: text('targetId', targetId), ...page(limit, offset) });
  }
}

function enabledOf(body: SetEnabledDto | undefined): boolean {
  if (typeof body?.enabled !== 'boolean') {
    throw new UnprocessableEntityException('enabled must be a boolean');
  }
  return body.enabled;
}

function page(limit?: string, offset?: string): { limit: number; offset: number } {
  const parsed = { limit: Number(limit ?? DEFAULT_LIMIT), offset: Number(offset ?? 0) };
  if (!Number.isInteger(parsed.limit) || parsed.limit < 1 || parsed.limit > MAX_LIMIT) {
    throw new BadRequestException(`limit must be an integer between 1 and ${MAX_LIMIT}`);
  }
  if (!Number.isSafeInteger(parsed.offset) || parsed.offset < 0) {
    throw new BadRequestException('offset must be a non-negative integer');
  }
  return parsed;
}

// ?search=a&search=b arrive sous forme de tableau.
function text(name: string, value: unknown): string | undefined {
  if (value === undefined || typeof value === 'string') return value;
  throw new BadRequestException(`${name} must be given once`);
}
