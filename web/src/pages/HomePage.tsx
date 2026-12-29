import { useEffect, useState } from 'react';
import { healthControllerCheck } from '../api/client';
import { useSearchParams } from 'react-router';

export function HomePage() {
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState('vérification…');

  useEffect(() => {
    healthControllerCheck().then(({response}) =>
      setStatus(response?.ok ? 'disponible' : 'indisponible'),
    );
  }, []);

  return (
    <>
      <h1>AREA</h1>
      {searchParams.get('oidc') === 'linked' && <p role="status">Compte Google lié.</p>}
      <p>Serveur : {status}</p>
    </>
  );
}
