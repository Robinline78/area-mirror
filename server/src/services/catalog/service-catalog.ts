import {
  ActionContext,
  PollResult,
  ReactionContext,
  RegisteredNode,
  ServiceAuth,
  ServiceDefinition,
  ServiceNodeKind,
  ServiceParameter,
} from './service-definition.js';

export class ServiceCatalogError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ServiceCatalogError';
  }
}

export class ServiceCatalog {
  private readonly nodes = new Map<string, RegisteredNode>();
  private readonly services = new Map<string, ServiceDefinition>();

  constructor(definitions: readonly ServiceDefinition[] = []) {
    for (const service of definitions) this.register(service);
  }

  register(service: ServiceDefinition): void {
    if (!service.id.trim() || this.services.has(service.id)) {
      throw new ServiceCatalogError(`Duplicate or empty service id: ${service.id}`);
    }
    const pending: RegisteredNode[] = [];
    const types = new Set<string>();
    for (const [kind, definitions] of [
      ['trigger', service.actions],
      ['reaction', service.reactions],
    ] as const) {
      for (const definition of definitions) {
        if (
          !definition.type.startsWith(`${service.id}.`) ||
          this.nodes.has(definition.type) ||
          types.has(definition.type)
        ) {
          throw new ServiceCatalogError(`Invalid or duplicate service type: ${definition.type}`);
        }
        const undeclared = (definition.recordedOutputs ?? []).find(
          (key) => !definition.outputs.includes(key),
        );
        if (undeclared !== undefined) {
          throw new ServiceCatalogError(
            `${definition.type} records an undeclared output: ${undeclared}`,
          );
        }
        types.add(definition.type);
        pending.push({ service, kind, definition });
      }
    }
    this.services.set(service.id, service);
    for (const node of pending) this.nodes.set(node.definition.type, node);
  }

  outputsOf(type: string): readonly string[] | undefined {
    return this.nodes.get(type)?.definition.outputs;
  }

  kindOf(type: string): ServiceNodeKind | undefined {
    return this.nodes.get(type)?.kind;
  }

  /** Outputs kept as-is in the run history; the others are reduced to their shape. */
  recordedOutputsOf(type: string): readonly string[] {
    return this.nodes.get(type)?.definition.recordedOutputs ?? [];
  }

  parametersOf(type: string): readonly ServiceParameter[] | undefined {
    return this.nodes.get(type)?.definition.parameters;
  }

  sensitiveParametersOf(type: string): readonly string[] {
    return (this.nodes.get(type)?.definition.parameters ?? [])
      .filter((parameter) => parameter.sensitive)
      .map((parameter) => parameter.name);
  }

  serviceOf(type: string): { id: string; auth: ServiceAuth } | undefined {
    const service = this.nodes.get(type)?.service;
    return service && { id: service.id, auth: service.auth };
  }

  serviceDefinitionOf(id: string): ServiceDefinition | undefined {
    return this.services.get(id);
  }

  validateParams(type: string, params: unknown): void {
    const node = this.nodes.get(type);
    if (!node) throw new ServiceCatalogError(`Unknown service type: ${type}`);
    if (!isRecord(params)) throw new ServiceCatalogError(`Parameters for ${type} must be an object`);

    const definitions = node.definition.parameters;
    const known = new Set(definitions.map(({ name }) => name));
    for (const key of Object.keys(params)) {
      if (!known.has(key)) throw new ServiceCatalogError(`Unknown parameter for ${type}: ${key}`);
    }
    for (const parameter of definitions) validateParameter(type, params, parameter);
  }

  async runReaction(
    type: string,
    params: unknown,
    context: ReactionContext,
  ): Promise<Record<string, unknown>> {
    const node = this.nodes.get(type);
    if (!node) throw new ServiceCatalogError(`Unknown service type: ${type}`);
    if (node.kind !== 'reaction') {
      throw new ServiceCatalogError(`${type} is a trigger and cannot run as a reaction`);
    }
    this.validateParams(type, params);
    const result = await (node.definition as ServiceDefinition['reactions'][number]).run(
      params as Record<string, unknown>,
      context,
    );
    if (!isRecord(result)) throw new ServiceCatalogError(`${type} returned a non-object result`);
    const published = new Set(node.definition.outputs);
    for (const key of Object.keys(result)) {
      if (!published.has(key)) {
        throw new ServiceCatalogError(`${type} returned undeclared output: ${key}`);
      }
    }
    return result;
  }

  async pollAction(
    type: string,
    params: unknown,
    context: ActionContext,
  ): Promise<PollResult> {
    const node = this.nodes.get(type);
    if (!node) throw new ServiceCatalogError(`Unknown service type: ${type}`);
    if (node.kind !== 'trigger') {
      throw new ServiceCatalogError(`${type} is a reaction and cannot be polled`);
    }
    this.validateParams(type, params);
    const result = await (node.definition as ServiceDefinition['actions'][number]).poll(
      params as Record<string, unknown>,
      context,
    );
    if (!isRecord(result) || !Array.isArray(result.events)) {
      throw new ServiceCatalogError(`${type} returned an invalid poll result`);
    }
    const published = new Set(node.definition.outputs);
    for (const event of result.events) {
      if (!isRecord(event) || typeof event.id !== 'string' || !event.id || !isRecord(event.payload)) {
        throw new ServiceCatalogError(`${type} returned an invalid event`);
      }
      for (const key of Object.keys(event.payload)) {
        if (!published.has(key)) {
          throw new ServiceCatalogError(`${type} returned undeclared output: ${key}`);
        }
      }
    }
    return result;
  }

  describe() {
    return [...this.services.values()].map((service) => ({
      id: service.id,
      name: service.name,
      description: service.description,
      auth: service.auth,
      actions: service.actions.map(({ type, name, description, parameters, outputs }) => ({
        kind: 'trigger' as const,
        type,
        name,
        description,
        parameters: parameters.map((parameter) => ({
          ...parameter,
          required: parameter.required ?? false,
        })),
        outputs,
      })),
      reactions: service.reactions.map(({ type, name, description, parameters, outputs }) => ({
        kind: 'reaction' as const,
        type,
        name,
        description,
        parameters: parameters.map((parameter) => ({
          ...parameter,
          required: parameter.required ?? false,
        })),
        outputs,
      })),
    }));
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateParameter(
  type: string,
  params: Record<string, unknown>,
  parameter: ServiceParameter,
): void {
  const value = params[parameter.name];
  if (value === undefined) {
    if (parameter.required) {
      throw new ServiceCatalogError(`Missing parameter for ${type}: ${parameter.name}`);
    }
    return;
  }
  const valid = parameter.type === 'object'
    ? isRecord(value)
    : typeof value === parameter.type;
  if (!valid) {
    throw new ServiceCatalogError(`Parameter ${parameter.name} for ${type} must be ${parameter.type}`);
  }
}
