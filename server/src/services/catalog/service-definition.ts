export type ParameterType = 'string' | 'number' | 'boolean' | 'object';

export interface ServiceParameter {
  name: string;
  type: ParameterType;
  required?: boolean;
  description?: string;
}

export interface ServiceAction {
  type: string;
  name: string;
  description?: string;
  parameters: readonly ServiceParameter[];
  outputs: readonly string[];
}

export interface ServiceReaction extends ServiceAction {
  run(params: Record<string, unknown>): Promise<Record<string, unknown>>;
}

export interface ServiceDefinition {
  id: string;
  name: string;
  description?: string;
  actions: readonly ServiceAction[];
  reactions: readonly ServiceReaction[];
}

export type ServiceNodeKind = 'trigger' | 'reaction';

export interface RegisteredNode {
  service: ServiceDefinition;
  kind: ServiceNodeKind;
  definition: ServiceAction | ServiceReaction;
}
