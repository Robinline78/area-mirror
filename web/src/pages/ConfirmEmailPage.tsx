import { useState } from 'react';
import { useSearchParams } from 'react-router';

export function ConfirmEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [message, setMessage] = useState('Clique pour confirmer ton adresse email.');
  const [busy, setBusy] = useState(false);

  async function confirm() {
    if (!token || busy) return;
    setBusy(true);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL ?? 'http://localhost:3000'}/auth/confirm-email`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }),
      });
      const result = await response.json();
      setMessage(response.ok ? 'Adresse confirmée. Tu peux te connecter.' : (result.message ?? 'Lien invalide ou expiré.'));
      window.history.replaceState({}, '', '/confirm-email');
    } catch {
      setMessage('Impossible de joindre le serveur. Réessaie plus tard.');
    } finally { setBusy(false); }
  }

  return <section><h1>Confirmation de l’email</h1><p>{token ? message : 'Lien de confirmation manquant.'}</p>{token && <button disabled={busy} onClick={confirm}>{busy ? 'Confirmation…' : 'Confirmer mon email'}</button>}</section>;
}
