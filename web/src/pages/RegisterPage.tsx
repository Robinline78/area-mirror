import { useState, type FormEvent } from 'react';
import { authControllerRegister } from '../api/client';
import { authErrorMessage } from '../auth/errors';

export function RegisterPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  // serveur renvoie lien confirmation
  const [confirmationUrl, setConfirmationUrl] = useState<string>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    const { data, response } = await authControllerRegister({ body: { email, password } });
    if (data) {
      setSent(true);
      setConfirmationUrl(data.confirmationUrl);
    } else {
      setError(authErrorMessage(response?.status));
    }
  }
  if (sent) {
    return (
      <p role="status">
        Email envoyé.{' '}
        {confirmationUrl && <a href={confirmationUrl}>Confirmer le compte (dev)</a>}
      </p>
    );
  }

  return (
    <form onSubmit={submit}>
      <h1>Créer un compte</h1>
      <label htmlFor="email">Email</label>
      <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <label htmlFor="password">Mot de passe (12 caractères minimum)</label>
      <input
        id="password"
        type="password"
        required
        minLength={12}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      {error && <p role="alert">{error}</p>}
      <button type="submit">Créer mon compte</button>
    </form>
  );
}