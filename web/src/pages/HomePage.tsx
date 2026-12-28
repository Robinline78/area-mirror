import { Link } from 'react-router';
import { useSession } from '../auth/session';

// home: the name and the next step only (sign up / log in, or the workflows)
export function HomePage() {
  const { session } = useSession();

  return (
    <section className="home">
      <h1>Area</h1>
      <div className="home-actions">
        {session ? (
          <>
            <Link className="btn-arrow glass" to="/workflows/new">
              Nouveau workflow
            </Link>
            <Link className="btn-arrow glass" to="/workflows">
              Mes workflows
            </Link>
          </>
        ) : (
          <>
            <Link className="btn-arrow glass" to="/register">
              Créer un compte
            </Link>
            <Link className="btn-arrow glass" to="/login">
              Se connecter
            </Link>
          </>
        )}
      </div>
    </section>
  );
}