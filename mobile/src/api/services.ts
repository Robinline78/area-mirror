// Services du catalogue et connexion à ceux qui demandent un compte (OAuth2) : appels à
// GET /about.json et aux routes /services/:id, avec le client généré (npm run api).
// Pas d'import de React Native ici : ce code se teste sans téléphone.
import {
  aboutControllerGetAbout,
  oAuthControllerAuthorize,
  oAuthControllerSubscription,
  oAuthControllerUnsubscribe,
} from './generated';
import { bearer, withTimeout } from './request';
import type { RunResult } from './runs';

export type ServiceStatus =
  | 'connected'
  | 'reconnect' // l'accès a expiré ou a été retiré chez le fournisseur
  | 'disconnected'
  | 'notNeeded' // service sans compte à connecter
  | 'notConfigured'; // le serveur n'a pas les identifiants de ce fournisseur

export type Service = { id: string; name: string; description: string | null; status: ServiceStatus };

export async function listServices(address: string, token: string): Promise<RunResult<Service[]>> {
  const { data, response } = await withTimeout((signal) =>
    aboutControllerGetAbout({ baseUrl: address, signal }),
  );
  if (response?.status !== 200 || !Array.isArray(data?.services)) return failure(response);

  // Un service sans action ni réaction ne sert encore à rien dans un workflow.
  const usable = data.services.filter((s) => s.actions.length + s.reactions.length > 0);
  const statuses = await Promise.all(
    usable.map((s) => (s.auth === 'oauth2' ? statusOf(address, token, s.id) : NOT_NEEDED)),
  );

  const services: Service[] = [];
  for (const [index, status] of statuses.entries()) {
    if (!status.ok) return status;
    const { id, name, description } = usable[index];
    services.push({ id, name, description: description ?? null, status: status.data });
  }
  return { ok: true, data: services };
}

// Fait autoriser l'accès dans le navigateur, puis demande au serveur si le service est connecté.
// L'adresse de retour dit seulement où revenir : une autre app pourrait l'imiter, donc on ne lit
// jamais le résultat dedans.
export async function connectService(
  address: string,
  token: string,
  serviceId: string,
  returnUrl: string,
  openBrowser: (url: string) => Promise<unknown>,
): Promise<RunResult<ServiceStatus>> {
  const { data, response } = await withTimeout((signal) =>
    oAuthControllerAuthorize({
      baseUrl: address,
      headers: bearer(token),
      path: { serviceId },
      body: { returnUrl },
      signal,
    }),
  );
  if (response?.status === 503) return { ok: true, data: 'notConfigured' };
  if (response?.status !== 200 || typeof data?.authorizationUrl !== 'string') {
    return failure(response);
  }
  await openBrowser(data.authorizationUrl);
  return statusOf(address, token, serviceId);
}

// revoked : le fournisseur a confirmé que l'accès est retiré chez lui aussi.
export async function disconnectService(
  address: string,
  token: string,
  serviceId: string,
): Promise<RunResult<{ revoked: boolean }>> {
  const { data, response } = await withTimeout((signal) =>
    oAuthControllerUnsubscribe({
      baseUrl: address,
      headers: bearer(token),
      path: { serviceId },
      signal,
    }),
  );
  if (response?.status !== 200) return failure(response);
  return { ok: true, data: { revoked: data?.providerRevoked === true } };
}

const NOT_NEEDED = { ok: true, data: 'notNeeded' } as const;

async function statusOf(
  address: string,
  token: string,
  serviceId: string,
): Promise<RunResult<ServiceStatus>> {
  const { data, response } = await withTimeout((signal) =>
    oAuthControllerSubscription({
      baseUrl: address,
      headers: bearer(token),
      path: { serviceId },
      signal,
    }),
  );
  if (response?.status === 503) return { ok: true, data: 'notConfigured' };
  if (response?.status !== 200 || !data) return failure(response);
  if (data.connected) return { ok: true, data: 'connected' };
  return { ok: true, data: data.status === 'NEEDS_REAUTH' ? 'reconnect' : 'disconnected' };
}

function failure(response: Response | undefined) {
  if (!response) return { ok: false, error: 'unreachable' } as const;
  if (response.status === 401) return { ok: false, error: 'expired' } as const;
  return { ok: false, error: 'server-error' } as const;
}
