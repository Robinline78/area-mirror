import { createBrowserRouter } from 'react-router';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ConfirmEmailPage } from './pages/ConfirmEmailPage';
import { RegisterPage } from './pages/RegisterPage';
import { LoginPage } from './pages/LoginPage';
import { BuilderPage } from './pages/BuilderPage';
import { WorkflowsPage } from './pages/WorkflowsPage';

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
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
