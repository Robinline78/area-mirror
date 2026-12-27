import { config } from 'dotenv';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service.js';
import { WorkflowsService } from '../workflows/workflows.service.js';
import { DEMO_EMAIL, seedDemo } from './seed-demo.js';
import { SeedModule } from './seed.module.js';

config({ path: resolve(process.cwd(), '../.env') });

const app = await NestFactory.createApplicationContext(SeedModule, {
  logger: ['error', 'warn'],
});
try {
  const { created, reset, discordEnabled } = await seedDemo(
    app.get(PrismaService),
    app.get(WorkflowsService),
    process.env,
  );
  console.info(`Demo account ready: ${DEMO_EMAIL}`);
  for (const name of created) console.info(`  created  ${name}`);
  for (const name of reset) console.info(`  reset    ${name}`);
  if (!discordEnabled) {
    console.info(
      'Discord workflows are disabled: set DEMO_DISCORD_WEBHOOK_URL to enable them.',
    );
  }
} catch (error) {
  console.error(
    `Seed failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
} finally {
  await app.close();
}
