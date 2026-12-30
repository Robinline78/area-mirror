import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { authControllerLogin } from '../api/client';
import { authErrorMessage } from '../auth/errors';
import { useSession } from '../auth/session';
import { AuthShell } from '../components/AuthShell';
import { PasswordField } from '../components/PasswordField';

export function LoginPage() {
  const navigate = useNavigate();
  const { signIn } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const { data, response } = await authControllerLogin({ body: { email, password } });
    setBusy(false);
    if (data) {
      signIn({ token: data.sessionToken, email: data.user.email, role: data.user.role });
      navigate('/workflows');
    } else {
      setError(authErrorMessage(response?.status));
    }
  }

  return (
    <AuthShell hero="Bon retour" lead="Tes workflows t'attendent.">
      <h1 className="auth-title">Se connecter</h1>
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
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
        />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn-arrow glass" type="submit" disabled={busy}>
          {busy ? 'Connexion…' : 'Se connecter'}
        </button>
      </form>
      <p className="auth-switch">
        Pas encore de compte ? <Link to="/register">Créer un compte</Link>
      </p>
    </AuthShell>
  );
}