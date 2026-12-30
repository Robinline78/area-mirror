import { useRef } from 'react';

type Props = {
  name: string;
  disabled: boolean; // current state of the account or service
  busy: boolean;
  warning: string; // what disabling does
  onChange: (enabled: boolean) => void;
};

// disable (after a confirmation) or enable an account or a service
export function EnableButton({ name, disabled, busy, warning, onChange }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const action = disabled ? 'Réactiver' : 'Désactiver';

  function click() {
    if (disabled) {
      onChange(true);
    } else {
      dialog.current!.returnValue = ''; // Escape keeps the previous answer
      dialog.current!.showModal();
    }
  }

  return (
    <>
      <button
        type="button"
        className="admin-button"
        aria-label={`${action} ${name}`}
        disabled={busy}
        onClick={click}
      >
        {action}
      </button>
      <dialog
        ref={dialog}
        className="admin-dialog"
        aria-label={`Désactiver ${name}`}
        onClose={() => dialog.current?.returnValue === 'confirm' && onChange(false)}
      >
        <form method="dialog">
          <h2>Désactiver {name} ?</h2>
          <p>{warning}</p>
          <div className="admin-dialog-actions">
            <button className="admin-button" value="cancel">
              Annuler
            </button>
            <button className="admin-button admin-button-danger" value="confirm">
              Désactiver
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
