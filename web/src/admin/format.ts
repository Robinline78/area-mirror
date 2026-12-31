import type { AdminLogEntryDto, AdminServiceDto, AdminWorkflowDto } from '../api/client';

// request failed messages of the admin pages
export function adminError(status: number | undefined): string {
  if (status === undefined) return 'Impossible de joindre le serveur. Réessaie plus tard.';
  if (status === 401) return 'Session expirée : reconnecte-toi.';
  if (status === 403) return 'Cette page est réservée aux administrateurs.';
  if (status === 404) return 'Introuvable : ce compte ou ce service n’existe pas.';
  if (status === 409) return 'Tu ne peux pas désactiver ton propre compte.';
  return 'Une erreur est survenue. Réessaie plus tard.';
}

// typed on the contract: a new action in the API breaks the build here
export const LOG_ACTIONS: Record<AdminLogEntryDto['action'], string> = {
  USER_DISABLED: 'Compte désactivé',
  USER_ENABLED: 'Compte réactivé',
  SERVICE_DISABLED: 'Service désactivé',
  SERVICE_ENABLED: 'Service réactivé',
  ADMIN_GRANTED: 'Rôle administrateur donné',
  ADMIN_REVOKED: 'Rôle administrateur retiré',
};

// the server replaces sensitive parameters (a Discord webhook url) by this text
const REDACTED = '[redacted]';

export function formatParam(value: unknown): string {
  if (value === REDACTED) return 'masqué';
  return typeof value === 'string' ? value : JSON.stringify(value);
}

type Service = Pick<AdminServiceDto, 'id' | 'name' | 'disabledAt'>;

// does this workflow really run, and if not, why
export function workflowState(
  workflow: Pick<AdminWorkflowDto, 'enabled' | 'nodes'>,
  userDisabled: boolean,
  services: Service[],
): { label: string; running: boolean } {
  if (!workflow.enabled) return { label: 'Mis en pause par son propriétaire', running: false };
  if (userDisabled) return { label: 'Arrêté : compte désactivé', running: false };

  const used = new Set(workflow.nodes.map((node) => node.type.split('.')[0]));
  const stopped = services.filter((service) => service.disabledAt && used.has(service.id));
  if (stopped.length > 0) {
    return { label: `Arrêté : ${stopped.map(({ name }) => name).join(', ')} désactivé`, running: false };
  }
  return { label: 'Actif', running: true };
}
