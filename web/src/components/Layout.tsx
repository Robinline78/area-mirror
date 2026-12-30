import { Link, NavLink, Outlet } from 'react-router';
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
      <div className="liquid" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <header className="topbar glass">
        <Link className="topbar-brand" to="/">
          Area
        </Link>
        <nav className="topbar-links" aria-label="Navigation principale">
          {session ? (
            <>
              <NavLink to="/workflows" end>
                Mes workflows
              </NavLink>
              <NavLink to="/workflows/new">Nouveau workflow</NavLink>
              {session.role === 'ADMIN' && <NavLink to="/admin">Admin</NavLink>}
              <span className="topbar-email" title={session.email}>{session.email}</span>
              <button type="button" className="topbar-logout" onClick={logout}>
                Se déconnecter
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login">Se connecter</NavLink>
              <NavLink to="/register">Créer un compte</NavLink>
            </>
          )}
        </nav>
      </header>
      <main>
        <Outlet />
      </main>
    </>
  );
}