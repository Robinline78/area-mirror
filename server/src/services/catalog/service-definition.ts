export type ParameterType = 'string' | 'number' | 'boolean' | 'object';

export interface ServiceParameter {
  name: string;
  type: ParameterType;
  required?: boolean;
  description?: string;
  /** Redact configured values from workflow run history (for secrets such as webhook URLs). */
  sensitive?: boolean;
}

/** What actions and reactions both declare. */
export interface ServiceNodeDefinition {
  type: string;
  name: string;
  description?: string;
  parameters: readonly ServiceParameter[];
  outputs: readonly string[];
  /**
   * Outputs safe to keep as-is in the run history (ids, dates, statuses).
   * Every other output is reduced to its shape, e.g. "string(42)". Default: none.
   */
  recordedOutputs?: readonly string[];
}

/** Given by the hook to every poll of an action. */
export interface ActionContext {
  /** What the previous poll returned; undefined on the first poll. */
  cursor?: string;
  /** Current time, given by the hook so polls are testable. */
  now: Date;
  signal: AbortSignal;
  /** The user's OAuth access token, only for services with auth 'oauth2'. */
  accessToken?: string;
}

/** One occurrence detected by a poll. */
export interface DetectedEvent {
  /** Stable id of the occurrence: the same occurrence must always give the same id. */
  id: string;
  /** Values published to the next nodes; keys must be declared in `outputs`. */
  payload: Record<string, unknown>;
}

export interface PollResult {
  events: readonly DetectedEvent[];
  /** Stored by the hook and given back on the next poll. */
  cursor?: string;
}

/** An Action: an event the product detects by polling the service. */
export interface ServiceAction extends ServiceNodeDefinition {
  poll(params: Record<string, unknown>, context: ActionContext): Promise<PollResult>;
}

/** Given by the engine to every reaction run. */
export interface ReactionContext {
  /** Aborted when the engine's timeout expires: pass it to fetch/axios. */
  signal: AbortSignal;
  /** The user's OAuth access token, only for services with auth 'oauth2'. */
  accessToken?: string;
}

export interface ServiceReaction extends ServiceNodeDefinition {
  run(params: Record<string, unknown>, context: ReactionContext): Promise<Record<string, unknown>>;
}

/** 'oauth2': the engine passes the user's token and fails the step if the account is not connected. */
export type ServiceAuth = 'oauth2' | 'none';

export type OAuthClientAuthMethod =
  'client_secret_post' | 'client_secret_basic';

export interface OAuthRevocationConfig {
  url: string;
  method?: 'POST' | 'DELETE';
  clientAuth?: OAuthClientAuthMethod;
  bodyFormat?: 'form' | 'json';
  tokenField?: string;
}

/** OAuth authorization-code settings for a service. Client secrets stay server-side. */
export interface OAuthProviderConfig {
  authorizationUrl: string;
  tokenUrl: string;
  clientId: string;
  clientSecret?: string;
  redirectUri: string;
  scopes?: readonly string[];
  pkce?: boolean;
  tokenAuthMethod?: OAuthClientAuthMethod;
  revocation?: OAuthRevocationConfig;
}

export interface ServiceDefinition {
  id: string;
  name: string;
  description?: string;
  auth: ServiceAuth;
  oauth?: OAuthProviderConfig;
  actions: readonly ServiceAction[];
  reactions: readonly ServiceReaction[];
}

export type ServiceNodeKind = 'trigger' | 'reaction';

export interface RegisteredNode {
  service: ServiceDefinition;
  kind: ServiceNodeKind;
  definition: ServiceAction | ServiceReaction;
}
