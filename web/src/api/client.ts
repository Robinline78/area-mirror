import { client } from './generated/client.gen';

// adresse du serveur (see dockerfile)
client.setConfig({
  baseUrl: import.meta.env.VITE_API_URL ?? 'http://localhost:3000',
});

export * from './generated';