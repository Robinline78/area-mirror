
// drun or step duration while ruuning
export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) 
    return '—';
  if (ms < 1000) 
    return `${ms} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

// date time of run (Browser time Zone)
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('fr-FR');
}

// request failed messages
export function requestError(status: number | undefined): string {
  if (status === 401) 
    return 'Session expirée : reconnecte-toi.';
  if (status === 404) 
    return "Ce workflow n'existe plus.";
  return "Impossible de joindre le serveur. Réessaie plus tard.";
}