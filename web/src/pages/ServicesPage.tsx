import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { oAuthControllerAuthorize, oAuthControllerUnsubscribe } from '../api/client';
import { loadServices, type Service } from '../services/loadServices';
import { ServiceCard } from '../services/ServiceCard';
import { serviceError } from '../services/status';

// services of  catalog, and accounts the user connects
export function ServicesPage() {
  const [params] = useSearchParams();
  const returnedId = params.get('service'); // set when provider answer back
  const [services, setServices] = useState<Service[]>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    loadServices().then((result) => {
      setServices(result.services);
      setError(result.error ?? '');

      const returned = result.services?.find((service) => service.id === returnedId);
      if (returned?.status === 'connected')
        setNotice(`${returned.name} est connecté.`);
      else if (returned)
        setError(`${returned.name} n'est pas connecté : l'autorisation n'a pas été terminée.`);
      if (returnedId)
        window.history.replaceState({}, '', '/services');
    });
  }, [returnedId]);

  async function connect(service: Service) {
    setBusyId(service.id);
    setError('');
    setNotice('');
    const { data, response } = await oAuthControllerAuthorize({ path: { serviceId: service.id } });
    setBusyId('');
    if (data)
        window.location.assign(data.authorizationUrl);
    else
        setError(serviceError(response?.status));
  }

  async function disconnect(service: Service) {
    setBusyId(service.id);
    setError('');
    setNotice('');
    const { data, response } = await oAuthControllerUnsubscribe({ path: { serviceId: service.id } });
    setBusyId('');
    if (!data)
        return setError(serviceError(response?.status));
    setServices((list) => list?.map((s) => (s.id === service.id ? { ...s, status: 'disconnected' } : s)));
    setNotice(
      data.providerRevoked
        ? `${service.name} est déconnecté.`
        : `${service.name} est déconnecté d'AREA, le service n'a pas confirmé le retrait de l'accès. Tu peux le retirer dans les réglages de ton compte ${service.name}.`,
    );
  }

  return (
    <>
      <div className="page-head">
        <h1 className="page-title">Mes services</h1>
      </div>
      <p>Connecte un service pour que tes workflows puissent l'utiliser.</p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <p className="service-notice" role="status">
        {notice}
      </p>
      {!services && !error && <p>Chargement…</p>}
      {services && (
        <ul className="wf-grid">
          {services.map((service) => (
            <ServiceCard
              key={service.id}
              service={service}
              busy={busyId === service.id}
              onConnect={() => connect(service)}
              onDisconnect={() => disconnect(service)}
            />
          ))}
        </ul>
      )}
    </>
  );
}