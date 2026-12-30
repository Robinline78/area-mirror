// Dates et durées des exécutions, écrites dans la langue de l'app.
// Pas d'import de React Native ici : ce code se teste sans téléphone.

// Le serveur envoie l'heure en UTC : elle est affichée dans le fuseau du téléphone.
export function formatDate(iso: string, language: string): string {
  return new Date(iso).toLocaleString(language, { dateStyle: 'medium', timeStyle: 'medium' });
}

export function formatDuration(ms: number, language: string): string {
  if (ms < 1000) return `${ms} ms`;
  const seconds = (ms / 1000).toLocaleString(language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return `${seconds} s`;
}
