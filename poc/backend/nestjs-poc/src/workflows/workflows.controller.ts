import {
  Body,
  Controller,
  Post,
} from '@nestjs/common';

import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { CreateWorkflowDto } from './dto/create-workflow.dto.js';

@ApiTags('Workflows')
@Controller('workflows')
export class WorkflowsController {
  @Post()
  @ApiOperation({
    summary: 'Créer un workflow',
    description: 'Reçoit et valide les informations d’un workflow.',
  })
  @ApiCreatedResponse({
    description: 'Workflow reçu avec succès.',
  })
  @ApiBadRequestResponse({
    description: 'Les données envoyées sont invalides.',
  })
  create(@Body() workflow: CreateWorkflowDto) {
    return {
      message: 'Workflow reçu avec succès',
      workflow,
    };
  }
}