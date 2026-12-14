import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { authControllerLogin } from '../api/client';
import { authErrorMessage } from '../auth/errors';
import { useSession } from '../auth/session';

export function LoginPage() {
  const navigate = useNavigate();
  const { signIn } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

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
    </form>
  );
}