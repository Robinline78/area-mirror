import { Link } from 'react-router';
import type { AdminLogEntryDto } from '../api/client';
import { formatDate } from '../workflows/format';
import { LOG_ACTIONS } from './format';

// admin actions, the newest first
export function LogTable({ entries }: { entries: AdminLogEntryDto[] }) {
  if (entries.length === 0) return <p>Aucune action enregistrée.</p>;

  return (
    <div className="admin-table glass">
      <table>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Action</th>
            <th scope="col">Cible</th>
            <th scope="col">Auteur</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.id}>
              <td>{formatDate(entry.createdAt)}</td>
              <td>{LOG_ACTIONS[entry.action]}</td>
              <td>
                {entry.action.startsWith('SERVICE') ? (
                  entry.targetLabel
                ) : (
                  <Link to={`/admin/users/${entry.targetId}`}>{entry.targetLabel}</Link>
                )}
              </td>
              <td>{entry.actorEmail ?? 'Commande sur le serveur'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
