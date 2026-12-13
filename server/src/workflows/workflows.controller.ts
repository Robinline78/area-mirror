import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponseDto } from '../common/dto/api-error-response.dto.js';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard.js';
import { WorkflowInputDto, WorkflowResponseDto } from './dto/workflow.dto.js';
import { WorkflowsService } from './workflows.service.js';

@ApiTags('Workflows')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('workflows')
export class WorkflowsController {
  constructor(private readonly workflows: WorkflowsService) {}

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
