import type { FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Feedback } from '../admin/Feedback';
import { PAGE_SIZE, Pager, usePage } from '../admin/Pager';
import { useAdminData } from '../admin/useAdminData';
import { adminControllerListUsers } from '../api/client';
import { formatDate } from '../workflows/format';

// all accounts, the newest first, with a search on the email
export function AdminUsersPage() {
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const page = usePage();
  const { data, error } = useAdminData(`${page} ${search}`, () =>
    adminControllerListUsers({
      query: { search: search || undefined, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE },
    }),
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = String(new FormData(event.currentTarget).get('q')).trim();
    setParams(q ? { q } : {});
  }

  return (
    <>
      <form className="admin-search" role="search" onSubmit={submit}>
        <input
          key={search}
          name="q"
          type="search"
          aria-label="Rechercher un compte par email"
          placeholder="Rechercher un email"
          defaultValue={search}
        />
        <button type="submit" className="admin-button">
          Rechercher
        </button>
      </form>
      <Feedback error={error} done={data && `${data.total} compte${data.total > 1 ? 's' : ''}`} />
      {!data && !error && <p>Chargement…</p>}
      {data && data.users.length > 0 && (
        <div className="admin-table glass">
          <table>
            <thead>
              <tr>
                <th scope="col">Email</th>
                <th scope="col">État</th>
                <th scope="col">Rôle</th>
                <th scope="col">Workflows</th>
                <th scope="col">Inscription</th>
              </tr>
            </thead>
            <tbody>
              {data.users.map((user) => (
                <tr key={user.id}>
                  <td>
                    <Link to={`/admin/users/${user.id}`}>{user.email}</Link>
                  </td>
                  <td>{user.disabledAt ? 'Désactivé' : user.confirmedAt ? 'Actif' : 'Email non confirmé'}</td>
                  <td>{user.role === 'ADMIN' ? 'Administrateur' : 'Utilisateur'}</td>
                  <td>{user.workflowCount}</td>
                  <td>{formatDate(user.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pager total={data.total} />}
    </>
  );
}
