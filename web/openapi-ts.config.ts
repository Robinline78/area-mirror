import { defineConfig } from '@hey-api/openapi-ts';

// read server contract and write client in src/api/generated
export default defineConfig({
  input: process.env.OPENAPI_URL ?? 'http://localhost:3000/openapi.json',
  output: 'src/api/generated',
  plugins: ['@hey-api/client-fetch'],
});