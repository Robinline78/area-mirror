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

  return (
    <>
      <nav>
        <Link to="/">AREA</Link>{' '}
        {session ? (
          <>
            <Link to="/workflows">Mes workflows</Link> <Link to="/workflows/new">Nouveau workflow</Link>{' '}
            {session.email}{' '}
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