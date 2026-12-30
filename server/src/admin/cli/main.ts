import { config } from 'dotenv';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { setRole } from './set-role.js';

config({ path: resolve(process.cwd(), '../.env') });

const app = await NestFactory.createApplicationContext(PrismaModule, {
  logger: ['error', 'warn'],
});
try {
  console.info(await setRole(app.get(PrismaService), process.argv.slice(2)));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await app.close();
}
