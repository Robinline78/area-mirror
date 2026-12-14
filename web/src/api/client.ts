import { getSessionToken } from '../auth/session';
import { client } from './generated/client.gen';

// adresse du serveur (see dockerfile)
client.setConfig({
  baseUrl: import.meta.env.VITE_API_URL ?? 'http://localhost:3000',
});

client.interceptors.request.use((request) => {
  const token = getSessionToken();
  if (token) request.headers.set('Authorization', `Bearer ${token}`);
  return request;
});

export * from './generated';