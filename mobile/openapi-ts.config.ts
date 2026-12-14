import { defineConfig } from '@hey-api/openapi-ts';

// Lit le contrat du serveur et écrit le client dans src/api/generated (même outil que le web).
export default defineConfig({
  input: process.env.OPENAPI_URL ?? 'http://localhost:3000/openapi.json',
  output: 'src/api/generated',
  plugins: ['@hey-api/client-fetch'],
});
