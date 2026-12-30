import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { authControllerRegister } from '../api/client';
import { authErrorMessage } from '../auth/errors';
import { AuthShell } from '../components/AuthShell';
import { PasswordField } from '../components/PasswordField';

export function RegisterPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  // in development without email, the server sends back the confirmation link
  const [confirmationUrl, setConfirmationUrl] = useState<string>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const { data, response } = await authControllerRegister({ body: { email, password } });
    setBusy(false);
    if (data) {
      setSent(true);
      setConfirmationUrl(data.confirmationUrl);
    } else {
      setError(authErrorMessage(response?.status));
    }
  }

  if (sent) {
    return (
      <AuthShell hero="Bienvenue" lead="Plus qu'une étape avant tes premiers workflows.">
        <h1 className="auth-title">Vérifie tes emails</h1>
        <p role="status">Un lien de confirmation a été envoyé à {email}.</p>
        {confirmationUrl && (
          <a className="btn-arrow glass" href={confirmationUrl}>
            Confirmer le compte (dev)
          </a>
        )}
      </AuthShell>
    );
  }

  return (
    <AuthShell hero="Bienvenue" lead="Un compte, et tes services travaillent pour toi.">
      <h1 className="auth-title">Créer un compte</h1>
      <form className="form" onSubmit={submit}>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            placeholder="nom@exemple.fr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <PasswordField
          id="password"
          label="Mot de passe"
          autoComplete="new-password"
          minLength={12}
          hint="12 caractères minimum."
          value={password}
          onChange={setPassword}
        />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn-arrow glass" type="submit" disabled={busy}>
          {busy ? 'Création…' : 'Créer mon compte'}
        </button>
      </form>
      <p className="auth-switch">
        Déjà un compte ? <Link to="/login">Se connecter</Link>
      </p>
    </AuthShell>
  );
}