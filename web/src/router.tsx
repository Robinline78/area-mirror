import { createBrowserRouter, Navigate } from 'react-router';
import { AdminLayout } from './components/AdminLayout';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ConfirmEmailPage } from './pages/ConfirmEmailPage';
import { RegisterPage } from './pages/RegisterPage';
import { LoginPage } from './pages/LoginPage';
import { BuilderPage } from './pages/BuilderPage';
import { WorkflowsPage } from './pages/WorkflowsPage';
import { AdminLogPage } from './pages/AdminLogPage';
import { AdminServicesPage } from './pages/AdminServicesPage';
import { AdminUserPage } from './pages/AdminUserPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { ServicesPage } from './pages/ServicesPage';

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/confirm-email', element: <ConfirmEmailPage /> },
      { path: '/register', element: <RegisterPage /> },
      { path: '/login', element: <LoginPage /> },
      { path: '/workflows', element: <WorkflowsPage /> },
      { path: '/workflows/new', element: <BuilderPage /> },
      { path: '/services', element: <ServicesPage /> },
      {
        path: '/admin',
        element: <AdminLayout />,
        children: [
          { index: true, element: <Navigate to="/admin/users" replace /> },
          { path: 'users', element: <AdminUsersPage /> },
          { path: 'users/:id', element: <AdminUserPage /> },
          { path: 'services', element: <AdminServicesPage /> },
          { path: 'log', element: <AdminLogPage /> },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
