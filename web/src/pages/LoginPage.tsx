import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { authControllerLogin } from '../api/client';
import { authErrorMessage } from '../auth/errors';
import { useSession } from '../auth/session';
import { AuthShell } from '../components/AuthShell';
import { PasswordField } from '../components/PasswordField';

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { signIn } = useSession();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const exchangeStarted = useRef(false);

  useEffect(() => {
    const code = searchParams.get('oidc_code');

    if (!code || exchangeStarted.current) {
      if (searchParams.get('oidc') === 'error') {
        setError('Connexion Google impossible. Réessaie.');
      }
      if (searchParams.get('oidc') === 'link_required') {
        setError(
          'Un compte AREA existe déjà avec cet email. Connecte-toi à ce compte, puis clique sur « Lier Google ».',
        );
      }
      return;
    }

    exchangeStarted.current = true;
    setBusy(true);

    const apiUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
    window.history.replaceState({}, '', '/login');

    void fetch(`${apiUrl}/auth/oidc/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('Google sign-in failed');

        const result = (await response.json()) as {
          sessionToken: string;
          user: { email: string; role?: 'USER' | 'ADMIN' };
        };

        signIn({
          token: result.sessionToken,
          email: result.user.email,
          ...(result.user.role ? { role: result.user.role } : {}),
        });
        navigate('/workflows', { replace: true });
      })
      .catch(() => {
        setError('Connexion Google impossible. Réessaie.');
      })
      .finally(() => {
        setBusy(false);
      });
  }, [navigate, searchParams, signIn]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');

    const { data, response } = await authControllerLogin({
      body: { email, password },
    });

    setBusy(false);
    if (data) {
      signIn({
        token: data.sessionToken,
        email: data.user.email,
        role: data.user.role,
      });
      navigate('/workflows');
    } else {
      setError(authErrorMessage(response?.status));
    }
  }

  return (
    <AuthShell hero="Bon retour" lead="Tes workflows t'attendent.">
      <h1 className="auth-title">Se connecter</h1>

      <a
        className="btn-arrow glass"
        href={`${import.meta.env.VITE_API_URL ?? 'http://localhost:3000'}/auth/oidc/google`}
      >
        Continuer avec Google
      </a>

      <p>ou avec ton compte AREA</p>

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
            onChange={(event) => setEmail(event.target.value)}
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