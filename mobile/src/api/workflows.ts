// Liste des workflows et interrupteur activer / désactiver : appels à GET /workflows et
// PATCH /workflows/:id/enabled, avec le client généré (npm run api).
// Le mobile ne construit pas les workflows : on les crée depuis le client web.
import { workflowsControllerList, workflowsControllerSetEnabled } from './generated';
import { bearer, withTimeout } from './request';

export type Workflow = { id: string; name: string; enabled: boolean };

export type WorkflowError =
  | 'expired'
  | 'not-found'
  | 'unreachable'
  | 'server-error';

export type ListResult = { ok: true; workflows: Workflow[] } | { ok: false; error: WorkflowError };

export type ToggleResult = { ok: true; enabled: boolean } | { ok: false; error: WorkflowError };

export async function listWorkflows(address: string, token: string): Promise<ListResult> {
  const { data, response } = await withTimeout((signal) =>
    workflowsControllerList({ baseUrl: address, headers: bearer(token), signal }),
  );
  if (!response) return { ok: false, error: 'unreachable' };

  if (response.status === 200 && Array.isArray(data)) {
    // On ne garde que ce que l'écran affiche.
    const workflows = data.map(({ id, name, enabled }) => ({ id, name, enabled: enabled === true }));
    return { ok: true, workflows };
  }
  if (response.status === 401) return { ok: false, error: 'expired' };
  return { ok: false, error: 'server-error' };
}

// Un workflow désactivé n'est plus exécuté par le serveur, même si son action se déclenche.
export async function setWorkflowEnabled(
  address: string,
  token: string,
  id: string,
  enabled: boolean,
): Promise<ToggleResult> {
  const { data, response } = await withTimeout((signal) =>
    workflowsControllerSetEnabled({
      baseUrl: address,
      headers: bearer(token),
      path: { id },
      body: { enabled },
      signal,
    }),
  );
  if (!response) return { ok: false, error: 'unreachable' };

  if (response.status === 200 && typeof data?.enabled === 'boolean') {
    return { ok: true, enabled: data.enabled };
  }
  if (response.status === 401) return { ok: false, error: 'expired' };
  if (response.status === 404) return { ok: false, error: 'not-found' };
  return { ok: false, error: 'server-error' };
}
