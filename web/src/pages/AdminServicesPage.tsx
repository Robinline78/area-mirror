import { useState } from 'react';
import { EnableButton } from '../admin/EnableButton';
import { Feedback } from '../admin/Feedback';
import { adminError } from '../admin/format';
import { useAdminData } from '../admin/useAdminData';
import { adminControllerListServices, adminControllerSetServiceEnabled, type AdminServiceDto } from '../api/client';
import { formatDate } from '../workflows/format';

// services of the catalog: state, use, and the button to stop or restart them
export function AdminServicesPage() {
  const { data, setData, error, setError } = useAdminData('', () => adminControllerListServices());
  const [busyId, setBusyId] = useState('');
  const [done, setDone] = useState('');

  async function setEnabled(service: AdminServiceDto, enabled: boolean) {
    setBusyId(service.id);
    setDone('');
    const { data: saved, response } = await adminControllerSetServiceEnabled({
      path: { id: service.id },
      body: { enabled },
    });
    setBusyId('');
    if (saved) {
      setData((list) => list?.map((s) => (s.id === saved.id ? saved : s)));
      setDone(`${saved.name} ${enabled ? 'réactivé' : 'désactivé'}.`);
    }
    setError(saved ? '' : adminError(response?.status));
  }

  return (
    <>
      <Feedback error={error} done={done} />
      {!data && !error && <p>Chargement…</p>}
      {data && (
        <div className="admin-table glass">
          <table>
            <thead>
              <tr>
                <th scope="col">Service</th>
                <th scope="col">État</th>
                <th scope="col">Workflows activés</th>
                <th scope="col">Comptes connectés</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {data.map((service) => (
                <tr key={service.id}>
                  <th scope="row">{service.name}</th>
                  <td>
                    {service.disabledAt ? `Désactivé le ${formatDate(service.disabledAt)}` : 'Actif'}
                    {service.disabledBy && ` par ${service.disabledBy}`}
                  </td>
                  <td>{service.activeWorkflows}</td>
                  <td>{service.auth === 'none' ? '—' : service.connectedAccounts}</td>
                  <td>
                    <EnableButton
                      name={service.name}
                      disabled={!!service.disabledAt}
                      busy={busyId === service.id}
                      warning={`Workflows activés qui l’utilisent et qui s’arrêteront : ${service.activeWorkflows}. Les événements manqués ne seront pas rattrapés.`}
                      onChange={(enabled) => setEnabled(service, enabled)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
