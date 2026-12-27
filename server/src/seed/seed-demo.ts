import {
  hashPassword,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../auth/password.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { WorkflowsService } from '../workflows/workflows.service.js';
import { demoWorkflows } from './demo-workflows.js';

export const DEMO_EMAIL = 'demo@area.local';
export const DEFAULT_DEMO_PASSWORD = 'demo-area-2026';

export interface SeedResult {
  created: string[];
  reset: string[];
  discordEnabled: boolean;
}

/** Crée le compte et les workflows de démo, ou les remet dans leur état d'origine. */
export async function seedDemo(
  prisma: PrismaService,
  workflows: WorkflowsService,
  env: NodeJS.ProcessEnv,
): Promise<SeedResult> {
  const passwordHash = await hashPassword(demoPassword(env));
  const webhookUrl = env.DEMO_DISCORD_WEBHOOK_URL?.trim() || undefined;

  const user = await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    create: { email: DEMO_EMAIL, passwordHash, confirmedAt: new Date() },
    update: { passwordHash, confirmedAt: new Date() },
    select: { id: true },
  });

  const existing = await workflows.list(user.id);
  const result: SeedResult = {
    created: [],
    reset: [],
    discordEnabled: webhookUrl !== undefined,
  };
  for (const workflow of demoWorkflows(webhookUrl)) {
    const current = existing.find(({ name }) => name === workflow.name);
    if (current) {
      await workflows.update(user.id, current.id, workflow);
      result.reset.push(workflow.name);
    } else {
      await workflows.create(user.id, workflow);
      result.created.push(workflow.name);
    }
  }
  return result;
}

// Le mot de passe par défaut est public : il ne doit jamais ouvrir un compte en production.
function demoPassword(env: NodeJS.ProcessEnv): string {
  const password = env.DEMO_PASSWORD;
  if (!password) {
    if (env.NODE_ENV === 'production') {
      throw new Error('DEMO_PASSWORD is required when NODE_ENV=production');
    }
    return DEFAULT_DEMO_PASSWORD;
  }
  if (
    password.length < PASSWORD_MIN_LENGTH ||
    password.length > PASSWORD_MAX_LENGTH
  ) {
    throw new Error(
      `DEMO_PASSWORD must contain between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters`,
    );
  }
  return password;
}
