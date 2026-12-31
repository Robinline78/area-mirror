
// messages envoye a l'utilisateur selon le code http.

export function authErrorMessage(status: number | undefined): string {
  if (status === undefined) return 'Impossible de joindre le serveur. Réessayer plus tard.';
  if (status === 401) return 'Email ou mot de passe incorrect, compte non confirmé.';
  if (status === 403) return 'Ce compte a été désactivé par un administrateur.';
  if (status === 422) return 'Email invalide, ou mot de passe trop court (12 caractères minimum).';
  if (status === 503) return "L'envoi de l'email de confirmation est indisponible. Réessayer plus tard.";
  return 'Une erreur est survenue. Réessayer plus tard.';
}