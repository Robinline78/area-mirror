import { BadRequestException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ServiceCatalog } from '../services/catalog/service-catalog.js';
import { validateWorkflow, type WorkflowNodeInput } from './engine/saveValidation.js';

const workflowWithNodes = { nodes: { orderBy: [{ branch: 'asc' as const }, { position: 'asc' as const }] } };

/** Le hook repart de maintenant. Ses événements déjà vus sont gardés : aucun n'est rejoué. */
const RESTART_HOOK = { hook: { upsert: { create: {}, update: { cursor: null, lastPolledAt: null } } } };

@Injectable()
export class WorkflowsService {
  constructor(private readonly prisma: PrismaService, private readonly catalog: ServiceCatalog) {}

  async create(userId: string, input: unknown) {
    const data = this.parseAndValidate(input);
    return this.prisma.workflow.create({
      data: {
        userId,
        name: data.name,
        enabled: data.enabled,
        nodes: { create: data.nodes.map(toCreateNode) },
      },
      include: workflowWithNodes,
    });
  }

  list(userId: string) {
    return this.prisma.workflow.findMany({
      where: { userId },
      include: workflowWithNodes,
      orderBy: { updatedAt: 'desc' },
    });
  }

  async get(userId: string, id: string) {
    const workflow = await this.prisma.workflow.findFirst({
      where: { id, userId },
      include: workflowWithNodes,
    });
    if (!workflow) throw new NotFoundException('Workflow not found');
    return workflow;
  }

  async update(userId: string, id: string, input: unknown) {
    const data = this.parseAndValidate(input);
    const existing = await this.get(userId, id);
    return this.prisma.workflow.update({
      where: { id: existing.id },
      data: {
        name: data.name,
        enabled: data.enabled,
        ...(isReactivation(existing, data.enabled) && RESTART_HOOK),
        nodes: {
          deleteMany: {},
          create: data.nodes.map(toCreateNode),
        },
      },
      include: workflowWithNodes,
    });
  }

  async setEnabled(userId: string, id: string, enabled: unknown) {
    if (typeof enabled !== 'boolean') {
      throw new UnprocessableEntityException('Workflow enabled must be a boolean');
    }
    const existing = await this.get(userId, id);
    return this.prisma.workflow.update({
      where: { id: existing.id },
      data: { enabled, ...(isReactivation(existing, enabled) && RESTART_HOOK) },
      include: workflowWithNodes,
    });
  }

  async remove(userId: string, id: string): Promise<void> {
    const existing = await this.get(userId, id);
    await this.prisma.workflow.delete({ where: { id: existing.id } });
  }

  private parseAndValidate(value: unknown): ParsedWorkflow {
    if (!isRecord(value)) throw invalidInput('Request body must be an object');
    const { name, enabled = false, nodes } = value;
    if (typeof name !== 'string' || name.trim().length === 0 || name.length > 120) {
      throw invalidInput('Workflow name must contain between 1 and 120 characters');
    }
    if (typeof enabled !== 'boolean') throw invalidInput('Workflow enabled must be a boolean');
    if (!Array.isArray(nodes)) throw invalidInput('Workflow nodes must be an array');

    const parsedNodes: WorkflowNodeInput[] = [];
    for (const [index, raw] of nodes.entries()) {
      if (!isRecord(raw)) throw invalidInput(`Node ${index} must be an object`);
      const { key, kind, type, branch = 'MAIN', position, params = {} } = raw;
      if (typeof key !== 'string' || key.length === 0) throw invalidInput(`Node ${index} needs a key`);
      if (kind !== 'TRIGGER' && kind !== 'REACTION' && kind !== 'CONDITION') {
        throw invalidInput(`Node "${key}" has an invalid kind`);
      }
      if (typeof type !== 'string' || type.length === 0) throw invalidInput(`Node "${key}" needs a type`);
      if (branch !== 'MAIN' && branch !== 'THEN' && branch !== 'ELSE') throw invalidInput(`Node "${key}" has an invalid branch`);
      if (!Number.isInteger(position) || (position as number) < 0) throw invalidInput(`Node "${key}" position must be a non-negative integer`);
      if (!isRecord(params)) throw invalidInput(`Node "${key}" parameters must be an object`);
      parsedNodes.push({ key, kind, type, branch, position: position as number, params });
    }

    const errors = validateWorkflow(parsedNodes, this.catalog);
    if (errors.length > 0) {
      throw new BadRequestException({ message: 'Workflow is invalid', errors });
    }
    return { name: name.trim(), enabled, nodes: parsedNodes };
  }
}

interface ParsedWorkflow {
  name: string;
  enabled: boolean;
  nodes: WorkflowNodeInput[];
}

/** Sans remise à zéro, un workflow réactivé traiterait d'un coup tout ce qui est arrivé pendant sa pause. */
function isReactivation(existing: { enabled: boolean }, enabled: boolean): boolean {
  return enabled && !existing.enabled;
}

function toCreateNode(node: WorkflowNodeInput) {
  return {
    key: node.key,
    kind: node.kind,
    type: node.type,
    branch: node.branch,
    position: node.position,
    params: node.params as Prisma.InputJsonValue,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalidInput(message: string) {
  return new UnprocessableEntityException(message);
}
