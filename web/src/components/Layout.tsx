import { Link, Outlet } from 'react-router';
import { authControllerLogout } from '../api/client';
import { useSession } from '../auth/session';

export function Layout() {
  const { session, signOut } = useSession();

  // server revoque session and forget the token (even if not answering)
  async function logout() {
    await authControllerLogout().catch(() => undefined);
    signOut();
  }

  async function linkGoogle() {
    const token = session?.token;
    if (!token) return;
    const response = await fetch(`${import.meta.env.VITE_API_URL ?? 'http://localhost:3000'}/auth/oidc/google/link`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) return;
    const result = await response.json() as { authorizationUrl: string };
    window.location.assign(result.authorizationUrl);
  }

  return (
    <>
      <nav>
        <Link to="/">AREA</Link>{' '}
        {session ? (
          <>
            <Link to="/workflows">Mes workflows</Link> <Link to="/workflows/new">Nouveau workflow</Link>{' '}
            {session.email}{' '}
            <button type="button" onClick={linkGoogle}>Lier Google</button>{' '}
            <button type="button" onClick={logout}>
              Se déconnecter
            </button>
          </>
        ) : (
          <>
            <Link to="/login">Se connecter</Link> <Link to="/register">Créer un compte</Link>
          </>
        )}
      </nav>
      <main>
        <Outlet />
      </main>
    </>
  );
}
