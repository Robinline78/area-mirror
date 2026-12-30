import { NavLink, Outlet } from 'react-router';

// tabs of the admin space. No role check here: the server answers 403 to a normal user
export function AdminLayout() {
  return (
    <>
      <div className="page-head">
        <h1 className="page-title">Administration</h1>
        <nav className="admin-tabs" aria-label="Administration">
          <NavLink to="/admin/users">Comptes</NavLink>
          <NavLink to="/admin/services">Services</NavLink>
          <NavLink to="/admin/log">Journal</NavLink>
        </nav>
      </div>
      <Outlet />
    </>
  );
}
