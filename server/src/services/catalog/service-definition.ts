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

/** Given by the engine to every reaction run. */
export interface ReactionContext {
  /** Aborted when the engine's timeout expires: pass it to fetch/axios. */
  signal: AbortSignal;
  /** The user's OAuth access token, only for services with auth 'oauth2'. */
  accessToken?: string;
}

export interface ServiceReaction extends ServiceAction {
  run(params: Record<string, unknown>, context: ReactionContext): Promise<Record<string, unknown>>;
}

/** 'oauth2': the engine passes the user's token and fails the step if the account is not connected. */
export type ServiceAuth = 'oauth2' | 'none';

export interface ServiceDefinition {
  id: string;
  name: string;
  description?: string;
  auth: ServiceAuth;
  actions: readonly ServiceAction[];
  reactions: readonly ServiceReaction[];
}

export type ServiceNodeKind = 'trigger' | 'reaction';

export interface RegisteredNode {
  service: ServiceDefinition;
  kind: ServiceNodeKind;
  definition: ServiceAction | ServiceReaction;
}
