import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import type { RunResult } from '../api/runs';
import { deleteToken, loadToken } from '../api/session';
import { loadServerAddress } from '../api/storage';
import type { WorkflowError } from '../api/workflows';
import type { TranslationKey } from '../i18n';

const MESSAGES: Record<Exclude<WorkflowError, 'expired'>, TranslationKey> = {
  'not-found': 'runs.notFound',
  unreachable: 'home.errors.unreachable',
  'server-error': 'home.errors.serverError',
};

// Charge les données d'un écran à chaque fois qu'il revient au premier plan, et quand on le tire
// vers le bas. `load` doit venir de useCallback, sinon l'écran se rechargerait en boucle.
export function useServerData<T>(
  load: (address: string, token: string) => Promise<RunResult<T>>,
) {
  const [data, setData] = useState<T | null>(null); // null : pas encore chargé
  const [message, setMessage] = useState<TranslationKey | null>('runs.loading');
  const [refreshing, setRefreshing] = useState(false);

  const request = useCallback(async () => {
    const token = await loadToken();
    const address = await loadServerAddress();
    // L'accueil renvoie lui-même vers la connexion quand il n'y a plus de token.
    if (token === null || address === null) return router.dismissTo('/');

    const result = await load(address, token);
    if (result.ok) {
      setData(result.data);
      setMessage(null);
    } else if (result.error === 'expired') {
      await deleteToken();
      router.dismissTo('/');
    } else {
      setMessage(MESSAGES[result.error]); // les données déjà affichées restent visibles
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

  return { data, message, refreshing, onRefresh };
}
