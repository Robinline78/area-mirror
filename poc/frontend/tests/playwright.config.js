import { defineConfig } from '@playwright/test'

export default defineConfig({
  reporter: 'list',
  workers: 1,
  // blazor et flutter chargent un runtime avant la page, il faut leur laisser du temps
  timeout: 60_000,
  expect: { timeout: 20_000 },
  use: { baseURL: process.env.BASE_URL },
})
