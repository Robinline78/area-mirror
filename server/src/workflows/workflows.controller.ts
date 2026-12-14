import {
  Body,
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponseDto } from '../common/dto/api-error-response.dto.js';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard.js';
import { WorkflowInputDto, WorkflowResponseDto } from './dto/workflow.dto.js';
import { RunHistory } from './history/run-history.service.js';
import {
  RunDetailDto,
  RunSummaryDto,
  SetWorkflowEnabledDto,
} from './dto/workflow-run.dto.js';
import { WorkflowsService } from './workflows.service.js';

@ApiTags('Workflows')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('workflows')
export class WorkflowsController {
  constructor(
    private readonly workflows: WorkflowsService,
    private readonly runHistory: RunHistory,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Créer un workflow après validation de sa structure' })
  @ApiResponse({ status: 201, type: WorkflowResponseDto })
  @ApiResponse({ status: 401, description: 'Session requise', type: ApiErrorResponseDto })
  @ApiResponse({ status: 400, description: 'Workflow invalide, avec une erreur structurée par nœud', type: ApiErrorResponseDto })
  @ApiResponse({ status: 422, description: 'Workflow invalide', type: ApiErrorResponseDto })
  create(@Req() request: AuthenticatedRequest, @Body() body: WorkflowInputDto) {
    return this.workflows.create(request.auth.user.id, body);
  }

  @Get()
  @ApiOperation({ summary: 'Lister les workflows du compte courant' })
  @ApiResponse({ status: 200, type: [WorkflowResponseDto] })
  list(@Req() request: AuthenticatedRequest) {
    return this.workflows.list(request.auth.user.id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Lire un workflow du compte courant' })
  @ApiResponse({ status: 200, type: WorkflowResponseDto })
  @ApiResponse({ status: 401, description: 'Session requise', type: ApiErrorResponseDto })
  @ApiResponse({ status: 404, description: 'Workflow introuvable', type: ApiErrorResponseDto })
  get(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.workflows.get(request.auth.user.id, id);
  }

  @Patch(':id/enabled')
  @ApiOperation({ summary: 'Activer ou désactiver un workflow' })
  @ApiResponse({ status: 200, type: WorkflowResponseDto })
  @ApiResponse({ status: 422, description: 'La valeur enabled doit être un booléen', type: ApiErrorResponseDto })
  @ApiResponse({ status: 401, description: 'Session requise', type: ApiErrorResponseDto })
  @ApiResponse({ status: 404, description: 'Workflow introuvable', type: ApiErrorResponseDto })
  setEnabled(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: SetWorkflowEnabledDto,
  ) {
    return this.workflows.setEnabled(request.auth.user.id, id, body.enabled);
  }

  @Get(':id/runs')
  @ApiOperation({ summary: 'Lister les dernières exécutions du workflow' })
  @ApiQuery({ name: 'limit', required: false, type: Number, minimum: 1, maximum: 100, example: 50 })
  @ApiResponse({ status: 200, type: [RunSummaryDto] })
  @ApiResponse({ status: 400, description: 'La limite doit être comprise entre 1 et 100', type: ApiErrorResponseDto })
  @ApiResponse({ status: 401, description: 'Session requise', type: ApiErrorResponseDto })
  @ApiResponse({ status: 404, description: 'Workflow introuvable', type: ApiErrorResponseDto })
  async listRuns(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Query('limit') limit?: string,
  ) {
    const parsedLimit = limit === undefined ? 50 : Number(limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
      throw new BadRequestException('limit must be an integer between 1 and 100');
    }
    const runs = await this.runHistory.listRuns(request.auth.user.id, id, parsedLimit);
    if (runs === null) throw new NotFoundException('Workflow not found');
    return runs;
  }

  @Get(':id/runs/:runId')
  @ApiOperation({ summary: 'Lire le résultat d’une exécution et celui de chaque nœud' })
  @ApiResponse({ status: 200, type: RunDetailDto })
  @ApiResponse({ status: 401, description: 'Session requise', type: ApiErrorResponseDto })
  @ApiResponse({ status: 404, description: 'Exécution introuvable', type: ApiErrorResponseDto })
  async getRun(
    @Req() request: AuthenticatedRequest,
    @Param('id') workflowId: string,
    @Param('runId') runId: string,
  ) {
    const run = await this.runHistory.getRun(request.auth.user.id, runId);
    if (!run || run.workflowId !== workflowId) {
      // Reuse the workflow ownership check so another user's workflow is never disclosed.
      await this.workflows.get(request.auth.user.id, workflowId);
      throw new NotFoundException('Run not found');
    }
    return run;
  }

  @Put(':id')
  @ApiOperation({ summary: 'Remplacer un workflow après validation de sa structure' })
  @ApiResponse({ status: 200, type: WorkflowResponseDto })
  @ApiResponse({ status: 401, description: 'Session requise', type: ApiErrorResponseDto })
  @ApiResponse({ status: 404, description: 'Workflow introuvable', type: ApiErrorResponseDto })
  @ApiResponse({ status: 400, description: 'Workflow invalide, avec une erreur structurée par nœud', type: ApiErrorResponseDto })
  @ApiResponse({ status: 422, description: 'Workflow invalide', type: ApiErrorResponseDto })
  update(@Req() request: AuthenticatedRequest, @Param('id') id: string, @Body() body: WorkflowInputDto) {
    return this.workflows.update(request.auth.user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprimer un workflow du compte courant' })
  @ApiResponse({ status: 204, description: 'Workflow supprimé' })
  @ApiResponse({ status: 401, description: 'Session requise', type: ApiErrorResponseDto })
  @ApiResponse({ status: 404, description: 'Workflow introuvable', type: ApiErrorResponseDto })
  remove(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.workflows.remove(request.auth.user.id, id);
  }
}
