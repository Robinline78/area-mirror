import { createBrowserRouter } from 'react-router';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ConfirmEmailPage } from './pages/ConfirmEmailPage';

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/confirm-email', element: <ConfirmEmailPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
