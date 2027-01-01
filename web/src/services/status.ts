import type { OAuthSubscriptionDto } from '../api/client';

export type ServiceStatus = 'connected' | 'reconnect' | 'disconnected' | 'notNeeded' | 'notConfigured';

// text and dot color of each status
export const SERVICE_STATUS: Record<ServiceStatus, { label: string; tone: string }> = {
  connected: { label: 'Connecté', tone: 'ok' },
  reconnect: { label: "À reconnecter : l'accès a expiré ou a été retiré", tone: 'error' },
  disconnected: { label: 'Non connecté', tone: 'none' },
  notNeeded: { label: 'Aucune connexion nécessaire', tone: 'ok' },
  notConfigured: { label: 'Pas encore disponible sur ce serveur', tone: 'none' },
};

// answer of GET /services/:id/subscription -> status, undefined when the request failed
export function subscriptionStatus(httpStatus: number | undefined, subscription: OAuthSubscriptionDto | undefined,): ServiceStatus | undefined {

    if (httpStatus === 503)
        return 'notConfigured';
    if (!subscription)
        return undefined;
    if (subscription.connected)
        return 'connected';
  return subscription.status === 'NEEDS_REAUTH' ? 'reconnect' : 'disconnected';
}

// request failed messages
export function serviceError(httpStatus: number | undefined): string {

    if (httpStatus === undefined)
        return 'Impossible de joindre le serveur. Réessaie plus tard.';
    if (httpStatus === 401)
        return 'Session expirée : reconnecte-toi.';
    if (httpStatus === 503)
        return "Ce service n'est pas encore disponible sur ce serveur.";
    return 'Une erreur est survenue. Réessaie plus tard.';
}