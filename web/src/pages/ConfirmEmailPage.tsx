import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { authControllerConfirmEmail } from '../api/client';
import { AuthShell } from '../components/AuthShell';

type State = 'idle' | 'busy' | 'done' | 'error';

export function ConfirmEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [state, setState] = useState<State>('idle');
  const [message, setMessage] = useState('Clique pour confirmer ton adresse email.');

  async function confirm() {
    if (!token || state === 'busy') return;
    setState('busy');
    const { data, response } = await authControllerConfirmEmail({ body: { token } });
    if (data) {
      setState('done');
      setMessage('Adresse confirmée. Tu peux te connecter.');
      // the link works only once: remove the token from the address bar
      window.history.replaceState({}, '', '/confirm-email');
    } else {
      setState('error');
      setMessage(response ? 'Lien invalide ou expiré.' : 'Impossible de joindre le serveur. Réessaie plus tard.');
    }
  }

  return (
    <AuthShell hero="Presque fini" lead="Un clic et ton compte est prêt.">
      <h1 className="auth-title">Confirmer l'email</h1>
      {token ? (
        <>
          <p className={state === 'error' ? 'form-error' : undefined} role="status">
            {message}
          </p>
          {state === 'done' ? (
            <Link className="btn-arrow glass" to="/login">
              Se connecter
            </Link>
          ) : (
            <button className="btn-arrow glass" type="button" disabled={state === 'busy'} onClick={confirm}>
              {state === 'busy' ? 'Confirmation…' : 'Confirmer mon email'}
            </button>
          )}
        </>
      ) : (
        <p className="form-error" role="alert">
          Lien de confirmation manquant.
        </p>
      )}
    </AuthShell>
  );
}
