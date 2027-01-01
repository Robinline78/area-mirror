import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import { healthControllerCheck } from '../api/client';
import { useSession } from '../auth/session';

// Home: show the next useful step for signed-in and signed-out users.
export function HomePage() {
  const { session } = useSession();
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState('vérification…');

  useEffect(() => {
    healthControllerCheck().then(({ response }) =>
      setStatus(response?.ok ? 'disponible' : 'indisponible'),
    );
  }, []);

  if (searchParams.has('oauth'))
    return <Navigate to={`/services?${searchParams}`} replace />;

  return (
    <section className="home">
      <h1>Area</h1>
      {searchParams.get('oidc') === 'linked' && (
        <p role="status">Compte Google lié.</p>
      )}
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
      <p>Serveur : {status}</p>
    </section>
  );
}
