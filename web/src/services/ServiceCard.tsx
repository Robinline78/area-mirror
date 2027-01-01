import { useRef } from 'react';
import type { Service } from './loadServices';
import { SERVICE_STATUS } from './status';

type Props = {
  service: Service;
  busy: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
};

// 1 service state, connect disconnect button, the account
export function ServiceCard({ service, busy, onConnect, onDisconnect }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { name, description, status } = service;
  const { label, tone } = SERVICE_STATUS[status];

  function askDisconnect() {
    dialog.current!.returnValue = ''; // keep previous answer
    dialog.current!.showModal();
  }

  return (
    <li className="wf-card glass">
      <h2>{name}</h2>
      {description && <p className="service-text">{description}</p>}
      <p className="wf-last">
        <span className={`dot dot-${tone}`} aria-hidden="true" />
        {label}
      </p>

      {(status === 'disconnected' || status === 'reconnect') && (
        <div className="wf-actions">
          <button
            type="button"
            className="btn-arrow glass btn-small"
            aria-label={`${status === 'reconnect' ? 'Reconnecter' : 'Connecter'} ${name}`}
            disabled={busy}
            onClick={onConnect}
          >
            {status === 'reconnect' ? 'Reconnecter' : 'Connecter'}
          </button>
        </div>
      )}

      {status === 'connected' && (
        <div className="wf-actions">
          <button
            type="button"
            className="admin-button"
            aria-label={`Déconnecter ${name}`}
            disabled={busy}
            onClick={askDisconnect}
          >
            Déconnecter
          </button>
          <dialog
            ref={dialog}
            className="admin-dialog"
            aria-label={`Déconnecter ${name}`}
            onClose={() => dialog.current?.returnValue === 'confirm' && onDisconnect()}
          >
            <form method="dialog">
              <h2>Déconnecter {name} ?</h2>
              <p>Tes workflows qui utilisent ce service ne fonctionneront plus tant que tu ne l'auras pas reconnecté.</p>
              <div className="admin-dialog-actions">
                <button className="admin-button" value="cancel">
                  Annuler
                </button>
                <button className="admin-button admin-button-danger" value="confirm">
                  Déconnecter
                </button>
              </div>
            </form>
          </dialog>
        </div>
      )}
    </li>
  );
}