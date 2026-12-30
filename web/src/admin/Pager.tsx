import { Link, useSearchParams } from 'react-router';

export const PAGE_SIZE = 20;

// page number kept in the url: the back button returns to the same page
export function usePage() {
  const [params] = useSearchParams();
  const page = Number(params.get('page'));
  return Number.isInteger(page) && page > 0 ? page : 1;
}

export function Pager({ total }: { total: number }) {
  const [params] = useSearchParams();
  const page = usePage();
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (pages === 1 && page === 1) return null;

  function to(target: number) {
    const next = new URLSearchParams(params);
    next.set('page', String(target));
    return `?${next}`;
  }

  return (
    <nav className="admin-pager" aria-label="Pages">
      {page > 1 && <Link to={to(Math.min(page - 1, pages))}>Précédente</Link>}
      <span>
        Page {page} sur {pages}
      </span>
      {page < pages && <Link to={to(page + 1)}>Suivante</Link>}
    </nav>
  );
}
