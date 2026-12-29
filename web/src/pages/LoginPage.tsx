import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { authControllerLogin } from '../api/client';
import { authErrorMessage } from '../auth/errors';
import { useSession } from '../auth/session';

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { signIn } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const exchangeStarted = useRef(false);

  useEffect(() => {
    const code = searchParams.get('oidc_code');
    if (!code || exchangeStarted.current) {
      if (searchParams.get('oidc') === 'error') setError('Connexion Google impossible. Réessaie.');
      if (searchParams.get('oidc') === 'link_required') {
        setError('Un compte AREA existe déjà avec cet email. Connecte-toi à ce compte, puis clique sur « Lier Google ».');
      }
      return;
    }
    exchangeStarted.current = true;
    const apiUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
    window.history.replaceState({}, '', '/login');
    void fetch(`${apiUrl}/auth/oidc/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    }).then(async (response) => {
      if (!response.ok) throw new Error('Google sign-in failed');
      const session = await response.json() as { sessionToken: string; user: { email: string } };
      signIn({ token: session.sessionToken, email: session.user.email });
      navigate('/', { replace: true });
    }).catch(() => setError('Connexion Google impossible. Réessaie.'));
  }, [navigate, searchParams, signIn]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const { data, response } = await authControllerLogin({ body: { email, password } });
    if (data) {
      signIn({ token: data.sessionToken, email: data.user.email });
      navigate('/');
    } else {
      setError(authErrorMessage(response?.status));
    }
  }

  return (
    <form onSubmit={submit}>
      <h1>Se connecter</h1>
      <a href={`${import.meta.env.VITE_API_URL ?? 'http://localhost:3000'}/auth/oidc/google`}>
        Continuer avec Google
      </a>
      <p>ou avec ton compte AREA</p>
      <label htmlFor="email">Email</label>
      <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <label htmlFor="password">Mot de passe</label>
      <input
        id="password"
        type="password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      {error && <p role="alert">{error}</p>}
      <button type="submit">Se connecter</button>
      <p><Link to="/register">Créer un compte AREA</Link></p>
    </form>
  );
}
