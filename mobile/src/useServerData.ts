import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import type { RunResult } from './api/runs';
import { deleteToken, loadToken } from './api/session';
import { loadServerAddress } from './api/storage';
import type { WorkflowError } from './api/workflows';
import type { TranslationKey } from './i18n';

type ShownError = Exclude<WorkflowError, 'expired'>;

export const ERROR_MESSAGES: Record<ShownError, TranslationKey> = {
  'not-found': 'runs.notFound',
  unreachable: 'home.errors.unreachable',
  'server-error': 'home.errors.serverError',
};

// Appelle le serveur avec la session enregistrée. Sans session, ou si elle a expiré, revient à
// l'accueil (qui renvoie vers la connexion) et ne renvoie rien.
export async function withSession<T>(
  call: (address: string, token: string) => Promise<RunResult<T>>,
): Promise<{ ok: true; data: T } | { ok: false; error: ShownError } | null> {
  const token = await loadToken();
  const address = await loadServerAddress();
  if (token !== null && address !== null) {
    const result = await call(address, token);
    if (result.ok) return result;
    if (result.error !== 'expired') return { ok: false, error: result.error };
    await deleteToken();
  }
  router.dismissTo('/');
  return null;
}

// Charge les données d'un écran à chaque fois qu'il revient au premier plan, et quand on le tire
// vers le bas. "load" doit venir de useCallback, sinon l'écran se rechargerait en boucle.
export function useServerData<T>(
  load: (address: string, token: string) => Promise<RunResult<T>>,
) {
  const [data, setData] = useState<T | null>(null); // null : pas encore chargé
  const [message, setMessage] = useState<TranslationKey | null>('runs.loading');
  const [refreshing, setRefreshing] = useState(false);

  const request = useCallback(async () => {
    const result = await withSession(load);
    if (result === null) return;
    if (result.ok) {
      setData(result.data);
      setMessage(null);
    } else {
      setMessage(ERROR_MESSAGES[result.error]); // les données déjà affichées restent visibles
    }
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void request();
    }, [request]),
  );

  async function onRefresh() {
    setRefreshing(true);
    await request();
    setRefreshing(false);
  }

  return { data, message, refreshing, onRefresh, reload: request };
}
