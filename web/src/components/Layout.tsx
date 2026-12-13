import { Link, Outlet } from 'react-router';
import { useSession } from '../auth/session';

export function Layout() {
  const { session, signOut } = useSession();

  return (
    <>
      <nav>
        <Link to="/">AREA</Link>{' '}
        {session ? (
          <>
            {session.email}{' '}
            <button type="button" onClick={signOut}>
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