import { useState } from 'react';
import { useParams } from 'react-router';
import { AdminWorkflow } from '../admin/AdminWorkflow';
import { EnableButton } from '../admin/EnableButton';
import { Feedback } from '../admin/Feedback';
import { adminError } from '../admin/format';
import { LogTable } from '../admin/LogTable';
import { useAdminData } from '../admin/useAdminData';
import {
  adminControllerGetUser,
  adminControllerListLog,
  adminControllerListServices,
  adminControllerListWorkflows,
  adminControllerSetUserEnabled,
  type AdminSubscriptionDto,
} from '../api/client';
import { useSession } from '../auth/session';
import { formatDate } from '../workflows/format';

const SUBSCRIPTION_STATUS: Record<AdminSubscriptionDto['status'], string> = {
  ACTIVE: 'connecté',
  NEEDS_REAUTH: 'à reconnecter',
  REVOKED: 'déconnecté',
};

// one account: its state, its connected services, its workflows and the admin actions on it
export function AdminUserPage() {
  const { id = '' } = useParams();
  const { session } = useSession();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');

  const user = useAdminData(id, () => adminControllerGetUser({ path: { id } }));
  const workflows = useAdminData(id, () => adminControllerListWorkflows({ path: { id } }));
  const services = useAdminData('', () => adminControllerListServices());
  // loaded again after an action, to show it
  const log = useAdminData(`${id} ${user.data?.disabledAt}`, () =>
    adminControllerListLog({ query: { targetId: id, limit: 20 } }),
  );

  async function setEnabled(enabled: boolean) {
    setBusy(true);
    setDone('');
    const { data, response } = await adminControllerSetUserEnabled({ path: { id }, body: { enabled } });
    setBusy(false);
    if (data) {
      user.setData(data);
      setDone(enabled ? 'Compte réactivé.' : 'Compte désactivé.');
    }
    user.setError(data ? '' : adminError(response?.status));
  }

  if (!user.data) return user.error ? <Feedback error={user.error} /> : <p>Chargement…</p>;

  const { email, role, createdAt, confirmedAt, disabledAt, subscriptions } = user.data;
  const error = user.error || workflows.error || services.error || log.error;

  return (
    <>
      <div className="admin-title">
        <h2>{email}</h2>
        {email === session?.email ? (
          <p>C’est ton compte : tu ne peux pas le désactiver.</p>
        ) : (
          <EnableButton
            name={email}
            disabled={!!disabledAt}
            busy={busy}
            warning="Ses sessions seront fermées, la connexion sera refusée et ses workflows s’arrêteront. Les événements manqués ne seront pas rattrapés."
            onChange={setEnabled}
          />
        )}
      </div>
      <Feedback error={error} done={done} />

      <dl className="admin-facts glass">
        <div>
          <dt>État</dt>
          <dd>{disabledAt ? `Désactivé le ${formatDate(disabledAt)}` : 'Actif'}</dd>
        </div>
        <div>
          <dt>Rôle</dt>
          <dd>{role === 'ADMIN' ? 'Administrateur' : 'Utilisateur'}</dd>
        </div>
        <div>
          <dt>Inscription</dt>
          <dd>{formatDate(createdAt)}</dd>
        </div>
        <div>
          <dt>Email confirmé</dt>
          <dd>{confirmedAt ? 'Oui' : 'Non'}</dd>
        </div>
        <div>
          <dt>Services connectés</dt>
          <dd>
            {subscriptions.map((s) => `${s.serviceId} (${SUBSCRIPTION_STATUS[s.status]})`).join(', ') || 'Aucun'}
          </dd>
        </div>
      </dl>

      <h2 className="admin-section">Workflows</h2>
      {workflows.data?.length === 0 && <p>Aucun workflow.</p>}
      {/* the state of a workflow depends on the services: wait for both */}
      {workflows.data && services.data && (
        <ul className="wf-grid">
          {workflows.data.map((workflow) => (
            <AdminWorkflow
              key={workflow.id}
              workflow={workflow}
              ownerId={id}
              ownerDisabled={!!disabledAt}
              services={services.data!}
            />
          ))}
        </ul>
      )}

      <h2 className="admin-section">Actions sur ce compte</h2>
      {log.data && <LogTable entries={log.data.entries} />}
    </>
  );
}
