import { useEffect, useState } from 'react';
import { healthControllerCheck } from '../api/client';

export function HomePage() {
  const [status, setStatus] = useState('vérification…');

  useEffect(() => {
    healthControllerCheck().then(({response}) =>
      setStatus(response?.ok ? 'disponible' : 'indisponible'),
    );
  }, []);

  return (
    <>
      <h1>AREA</h1>
      <p>Serveur : {status}</p>
    </>
  );
}