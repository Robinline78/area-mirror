import { Feedback } from '../admin/Feedback';
import { LogTable } from '../admin/LogTable';
import { PAGE_SIZE, Pager, usePage } from '../admin/Pager';
import { useAdminData } from '../admin/useAdminData';
import { adminControllerListLog } from '../api/client';

// every admin action with its author and date
export function AdminLogPage() {
  const page = usePage();
  const { data, error } = useAdminData(String(page), () =>
    adminControllerListLog({ query: { limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE } }),
  );

  return (
    <>
      <Feedback error={error} />
      {!data && !error && <p>Chargement…</p>}
      {data && <LogTable entries={data.entries} />}
      {data && <Pager total={data.total} />}
    </>
  );
}
