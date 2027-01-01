import { Link, NavLink, Outlet } from 'react-router';
import { authControllerLogout } from '../api/client';
import { useSession } from '../auth/session';

export function Layout() {
  const { session, signOut } = useSession();

  // Révoque la session sur le serveur et efface le jeton local même si l’API échoue.
  async function logout() {
    await authControllerLogout().catch(() => undefined);
    signOut();
  }

  async function linkGoogle() {
    const token = session?.token;
    if (!token) return;

    const response = await fetch(
      `${import.meta.env.VITE_API_URL ?? 'http://localhost:3000'}/auth/oidc/google/link`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    if (!response.ok) return;

    const result = (await response.json()) as { authorizationUrl: string };
    window.location.assign(result.authorizationUrl);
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
              <NavLink to="/services">Mes services</NavLink>
              {'role' in session && session.role === 'ADMIN' && (
                <NavLink to="/admin">Admin</NavLink>
              )}
              <span className="topbar-email" title={session.email}>
                {session.email}
              </span>
              <button type="button" onClick={linkGoogle}>
                Lier Google
              </button>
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
