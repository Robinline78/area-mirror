import { nodesOfBranch, type Branch } from './condition.js';
import { extractPaths } from './keypath.js';

export type NodeKind = 'TRIGGER' | 'REACTION' | 'CONDITION';

export interface WorkflowNodeInput {
  key: string;
  kind: NodeKind;
  type: string;
  branch: Branch;
  position: number;
  params: unknown;
}

export type CatalogKind = 'trigger' | 'reaction';

export interface ParameterSpec {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'object';
  required?: boolean;
}

/** Ce que la validation lit dans le catalogue des services ; undefined si le type n'existe pas. */
export interface NodeCatalog {
  outputsOf(type: string): readonly string[] | undefined;
  kindOf(type: string): CatalogKind | undefined;
  parametersOf(type: string): readonly ParameterSpec[] | undefined;
}

export type ValidationRule =
  | 'single_trigger'
  | 'trigger_first'
  | 'single_condition'
  | 'condition_in_main'
  | 'condition_last'
  | 'branch_without_condition'
  | 'empty_main'
  | 'empty_condition_branches'
  | 'positions'
  | 'duplicate_key'
  | 'unknown_type'
  | 'wrong_kind'
  | 'missing_param'
  | 'unknown_param'
  | 'invalid_param'
  | 'invalid_reference'
  | 'unknown_reference'
  | 'reference_not_before'
  | 'unknown_output';

export interface ValidationError {
  rule: ValidationRule;
  nodeKey?: string;
  message: string;
}

const BRANCHES: readonly Branch[] = ['MAIN', 'THEN', 'ELSE'];

export function validateWorkflow(
  nodes: readonly WorkflowNodeInput[],
  catalog: NodeCatalog,
): ValidationError[] {
  const safe = safeCatalog(catalog);
  return [
    ...checkKeysAndTypes(nodes, safe),
    ...checkPositions(nodes),
    ...checkStructure(nodes),
    ...checkParams(nodes, safe),
    ...checkReferences(nodes, safe),
  ];
}

// Un catalogue lu comme objet JS rendrait une fonction héritée pour "toString" :
// seules une liste ou une valeur attendue comptent.
function safeCatalog(catalog: NodeCatalog): NodeCatalog {
  return {
    outputsOf: (type) => {
      const outputs = catalog.outputsOf(type);
      return Array.isArray(outputs) ? outputs : undefined;
    },
    kindOf: (type) => {
      const kind = catalog.kindOf(type);
      return kind === 'trigger' || kind === 'reaction' ? kind : undefined;
    },
    parametersOf: (type) => {
      const parameters = catalog.parametersOf(type);
      return Array.isArray(parameters) ? parameters : undefined;
    },
  };
}

function checkKeysAndTypes(
  nodes: readonly WorkflowNodeInput[],
  catalog: NodeCatalog,
): ValidationError[] {
  const errors: ValidationError[] = [];
  const seen = new Set<string>();

  for (const node of nodes) {
    if (seen.has(node.key)) {
      errors.push({
        rule: 'duplicate_key',
        nodeKey: node.key,
        message: `Key "${node.key}" is used by more than one node`,
      });
    }
    seen.add(node.key);

    if (node.kind === 'CONDITION') continue;
    if (catalog.outputsOf(node.type) === undefined) {
      errors.push({
        rule: 'unknown_type',
        nodeKey: node.key,
        message: `Unknown node type "${node.type}"`,
      });
    } else if (catalog.kindOf(node.type) !== expectedKind(node)) {
      errors.push({
        rule: 'wrong_kind',
        nodeKey: node.key,
        message: `"${node.type}" cannot be used as a ${node.kind.toLowerCase()}`,
      });
    }
  }
  return errors;
}

function expectedKind(node: WorkflowNodeInput): CatalogKind {
  return node.kind === 'TRIGGER' ? 'trigger' : 'reaction';
}

/** Une valeur contenant un {{ chemin }} n'est vérifiée qu'à l'exécution, après substitution. */
function checkParams(
  nodes: readonly WorkflowNodeInput[],
  catalog: NodeCatalog,
): ValidationError[] {
  const errors: ValidationError[] = [];

  for (const node of nodes) {
    if (node.kind === 'CONDITION') continue;
    const specs = catalog.parametersOf(node.type);
    if (!specs) continue;

    if (!isRecord(node.params)) {
      errors.push({
        rule: 'invalid_param',
        nodeKey: node.key,
        message: 'Parameters must be an object',
      });
      continue;
    }
    const params = node.params;
    const known = new Set(specs.map((spec) => spec.name));

    for (const key of Object.keys(params)) {
      if (!known.has(key)) {
        errors.push({
          rule: 'unknown_param',
          nodeKey: node.key,
          message: `Unknown parameter "${key}"`,
        });
      }
    }

    for (const spec of specs) {
      const value = Object.hasOwn(params, spec.name)
        ? params[spec.name]
        : undefined;
      if (value === undefined) {
        if (spec.required) {
          errors.push({
            rule: 'missing_param',
            nodeKey: node.key,
            message: `Missing parameter "${spec.name}"`,
          });
        }
      } else if (
        extractPaths(value).length === 0 &&
        !hasType(value, spec.type)
      ) {
        errors.push({
          rule: 'invalid_param',
          nodeKey: node.key,
          message: `Parameter "${spec.name}" must be ${spec.type}`,
        });
      }
    }
  }
  return errors;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasType(value: unknown, type: ParameterSpec['type']): boolean {
  return type === 'object' ? isRecord(value) : typeof value === type;
}

function checkPositions(
  nodes: readonly WorkflowNodeInput[],
): ValidationError[] {
  const errors: ValidationError[] = [];

  for (const branch of BRANCHES) {
    const ordered = nodesOfBranch(nodes, branch);
    if (ordered.some((node, index) => node.position !== index)) {
      errors.push({
        rule: 'positions',
        message: `Positions in ${branch} must go from 0 to ${ordered.length - 1} without gaps`,
      });
    }
  }
  return errors;
}

function checkStructure(
  nodes: readonly WorkflowNodeInput[],
): ValidationError[] {
  const errors: ValidationError[] = [];
  const main = nodesOfBranch(nodes, 'MAIN');
  const thenNodes = nodesOfBranch(nodes, 'THEN');
  const elseNodes = nodesOfBranch(nodes, 'ELSE');
  const triggers = nodes.filter((node) => node.kind === 'TRIGGER');
  const conditions = nodes.filter((node) => node.kind === 'CONDITION');

  if (triggers.length !== 1) {
    errors.push({
      rule: 'single_trigger',
      message: `A workflow needs exactly one trigger, found ${triggers.length}`,
    });
  }
  for (const trigger of triggers) {
    if (trigger.branch !== 'MAIN' || trigger.position !== 0) {
      errors.push({
        rule: 'trigger_first',
        nodeKey: trigger.key,
        message: 'The trigger must be the first node of MAIN',
      });
    }
  }

  if (conditions.length > 1) {
    errors.push({
      rule: 'single_condition',
      message: `A workflow has at most one condition, found ${conditions.length}`,
    });
  }
  for (const condition of conditions) {
    if (condition.branch !== 'MAIN') {
      errors.push({
        rule: 'condition_in_main',
        nodeKey: condition.key,
        message: 'A condition cannot be inside THEN or ELSE',
      });
    } else if (main.at(-1) !== condition) {
      errors.push({
        rule: 'condition_last',
        nodeKey: condition.key,
        message: 'The condition must be the last node of MAIN',
      });
    }
  }

  if (conditions.length === 0) {
    for (const node of [...thenNodes, ...elseNodes]) {
      errors.push({
        rule: 'branch_without_condition',
        nodeKey: node.key,
        message: `Node is in ${node.branch} but the workflow has no condition`,
      });
    }
  }

  if (main.every((node) => node.kind === 'TRIGGER')) {
    errors.push({
      rule: 'empty_main',
      message: 'MAIN needs at least one node after the trigger',
    });
  }

  if (
    conditions.length > 0 &&
    thenNodes.length === 0 &&
    elseNodes.length === 0
  ) {
    errors.push({
      rule: 'empty_condition_branches',
      nodeKey: conditions[0].key,
      message: 'THEN and ELSE cannot both be empty',
    });
  }
  return errors;
}

function nodesBefore(
  node: WorkflowNodeInput,
  nodes: readonly WorkflowNodeInput[],
): WorkflowNodeInput[] {
  return nodes.filter((other) =>
    other.branch === node.branch
      ? other.position < node.position
      : other.branch === 'MAIN',
  );
}

function checkReferences(
  nodes: readonly WorkflowNodeInput[],
  catalog: NodeCatalog,
): ValidationError[] {
  const errors: ValidationError[] = [];
  const outputsOfNode = (node: WorkflowNodeInput): readonly string[] =>
    node.kind === 'CONDITION' ? [] : (catalog.outputsOf(node.type) ?? []);

  for (const node of nodes) {
    const visible = nodesBefore(node, nodes);

    for (const path of extractPaths(node.params)) {
      const segments = path.split('.');
      if (segments.length < 2 || segments.some((segment) => segment === '')) {
        errors.push({
          rule: 'invalid_reference',
          nodeKey: node.key,
          message: `"{{ ${path} }}" must look like {{ node.key }}`,
        });
        continue;
      }

      const [targetKey, field] = segments;
      const target = nodes.find((other) => other.key === targetKey);
      if (!target) {
        errors.push({
          rule: 'unknown_reference',
          nodeKey: node.key,
          message: `"{{ ${path} }}" refers to a node that does not exist`,
        });
      } else if (!visible.includes(target)) {
        errors.push({
          rule: 'reference_not_before',
          nodeKey: node.key,
          message: `"{{ ${path} }}" refers to a node that does not run before this one`,
        });
      } else if (!outputsOfNode(target).includes(field)) {
        errors.push({
          rule: 'unknown_output',
          nodeKey: node.key,
          message: `"{{ ${path} }}": node "${targetKey}" does not publish "${field}"`,
        });
      }
    }
  }
  return errors;
}
